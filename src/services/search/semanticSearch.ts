import 'server-only'
import { createHash } from 'node:crypto'
import { authoredContentText } from '@/components/editor/content-text'
import { extractSemanticSources } from '@/domain/search/semanticCorpus'
import type { SemanticIndexStatus, SemanticSearchRequest } from '@/domain/search/semanticSearch'
import type { World } from '@/domain/worlds/world'
import { getSemanticSearchRepository, getWorldRepository } from '@/repositories'
import type { SemanticArticle, SemanticSearchRepository } from '@/repositories/contracts/semanticSearchRepository'
import { getLocalSemanticModel, SemanticSetupError, type LocalSemanticModel } from './localSemanticModel'

const extractionVersion = 1
const idleDelayMs = 5_000
const modelError = 'A pesquisa semântica não conseguiu usar o modelo local. Verifique a instalação do Python e o cache do modelo.'
const indexError = 'Não foi possível atualizar o índice semântico. Tente indexar novamente.'
const unavailable = { available: false, enabled: false, active: 0, indexed: 0, running: false, preparing: false, error: null } satisfies SemanticIndexStatus

interface IndexJob {
  running: boolean
  error: string | null
  model?: LocalSemanticModel
}

const processState = globalThis as typeof globalThis & { canonSemanticJobs?: Map<string, IndexJob> }
const jobs = processState.canonSemanticJobs ??= new Map<string, IndexJob>()

export class SemanticSearchError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

function profileFor(world: World, model: LocalSemanticModel): string {
  const definitions = world.entityTypes.map(({ id, properties }) => ({ id, properties }))
  return createHash('sha256').update(JSON.stringify([extractionVersion, model.key, definitions])).digest('hex')
}

async function loadModel(): Promise<LocalSemanticModel> {
  try {
    return await getLocalSemanticModel()
  } catch (error) {
    throw new SemanticSearchError(error instanceof SemanticSetupError ? error.message : modelError, 503)
  }
}

function schedule(repo: SemanticSearchRepository, worldId: string, job: IndexJob, delay: number): void {
  setTimeout(() => { void runBatch(repo, worldId, job) }, delay).unref()
}

async function runBatch(repo: SemanticSearchRepository, worldId: string, job: IndexJob): Promise<void> {
  let world: World
  try {
    world = await getWorldRepository().getWorld(worldId)
  } catch {
    // O mundo pode ter ido para a lixeira desde a última iteração.
    if (jobs.get(worldId) === job) jobs.delete(worldId)
    return
  }
  try {
    const model = job.model ??= await loadModel()
    const profile = profileFor(world, model)
    repo.useProfile(worldId, profile)
    const pending = repo.pending(worldId, profile)
    job.running = pending.length > 0
    for (const article of pending) await indexArticle(repo, model, world, profile, article)
    schedule(repo, worldId, job, pending.length ? 0 : idleDelayMs)
  } catch (error) {
    job.error = error instanceof SemanticSearchError ? error.message : indexError
    job.running = false
  }
}

async function indexArticle(repo: SemanticSearchRepository, model: LocalSemanticModel, world: World, profile: string, article: SemanticArticle): Promise<void> {
  const type = world.entityTypes.find((definition) => definition.id === article.entity.type)
  const sources = extractSemanticSources(article.entity, article.content, type, authoredContentText)
  const inputs = sources.map(({ source, label, text }) => ({
    text,
    context: source === 'identity' ? '' : [article.entity.title, label].join('\n'),
  }))
  const encoded = await model.encodeSources(inputs).catch(() => {
    throw new SemanticSearchError(modelError, 503)
  })
  const chunks = encoded.map(({ sourceIndex, text, vector }) => {
    const { source, pageId, label } = sources[sourceIndex]
    return { source, pageId, label, text, vector }
  })
  repo.publish(world.id, article.entity.id, article.revision, profile, chunks)
}

function begin(repo: SemanticSearchRepository, worldId: string): void {
  const job: IndexJob = { running: true, error: null }
  jobs.set(worldId, job)
  schedule(repo, worldId, job, 0)
}

export function resumeSemanticIndex(worldId: string): void {
  const repo = getSemanticSearchRepository()
  if (repo?.isEnabled(worldId) && !jobs.has(worldId)) begin(repo, worldId)
}

export function getSemanticIndexStatus(world: World): SemanticIndexStatus {
  const repo = getSemanticSearchRepository()
  if (!repo) return unavailable
  if (repo.isEnabled(world.id) && !jobs.has(world.id)) begin(repo, world.id)
  const job = jobs.get(world.id)
  const profile = job?.model ? profileFor(world, job.model) : undefined
  return {
    ...repo.progress(world.id, profile), available: true,
    running: job?.running ?? false, preparing: Boolean(job?.running && !job.model), error: job?.error ?? null,
  }
}

export function startSemanticIndex(world: World): SemanticIndexStatus {
  const repo = getSemanticSearchRepository()
  if (!repo) throw new SemanticSearchError('A pesquisa semântica requer uma biblioteca SQLite.', 409)
  repo.enable(world.id)
  const job = jobs.get(world.id)
  if (!job || job.error) begin(repo, world.id)
  return getSemanticIndexStatus(world)
}

export async function searchWorldSemantically(world: World, { query, limit, source, type }: SemanticSearchRequest) {
  const repo = getSemanticSearchRepository()
  if (!repo) throw new SemanticSearchError('A pesquisa semântica requer uma biblioteca SQLite.', 409)
  if (type && !world.entityTypes.some(({ id }) => id === type)) {
    throw new SemanticSearchError('Escolha um tipo de registro deste mundo.', 400)
  }
  const status = getSemanticIndexStatus(world)
  if (!status.enabled || !status.indexed) return { results: [], status }
  const model = jobs.get(world.id)?.model ?? await loadModel()
  const vector = await model.encodeQuery(query).catch(() => {
    throw new SemanticSearchError(modelError, 503)
  })
  const profile = profileFor(world, model)
  const results = repo.search(world.id, profile, vector, { limit, source, type })
  return { results, status: { ...status, ...repo.progress(world.id, profile) } }
}
