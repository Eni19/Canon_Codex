import 'server-only'
import { createHash, randomUUID } from 'node:crypto'
import { authoredContentText } from '@/components/editor/content-text'
import { extractSemanticSources } from '@/domain/search/semanticCorpus'
import {
  semanticModelVersion,
  type SemanticIndexJob,
  type SemanticIndexPublication,
  type SemanticIndexStatus,
  type SemanticSearchRequest,
} from '@/domain/search/semanticSearch'
import type { World } from '@/domain/worlds/world'
import { getSemanticSearchRepository } from '@/repositories'
import type { SemanticArticle, SemanticSearchRepository } from '@/repositories/contracts/semanticSearchRepository'

const extractionVersion = 1
const jobLifetimeMs = 10 * 60_000
const unavailable: SemanticIndexStatus = { available: false, enabled: false, active: 0, indexed: 0 }

interface IndexJob {
  id: string
  entityId: string
  revision: number
  sources: ReturnType<typeof extractSemanticSources>
}

interface IndexBatch {
  profile: string
  expiresAt: number
  jobs: Map<string, IndexJob>
}

// Jobs are replaceable in-memory tickets. Pending revisions and completed work live in SQLite.
const processState = globalThis as typeof globalThis & { canonBrowserSemanticBatches?: Map<string, IndexBatch> }
const batches = processState.canonBrowserSemanticBatches ??= new Map<string, IndexBatch>()

export class SemanticSearchError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

function profileFor(world: World): string {
  const definitions = world.entityTypes.map(({ id, properties }) => ({ id, properties }))
  return createHash('sha256').update(JSON.stringify([extractionVersion, semanticModelVersion, definitions])).digest('hex')
}

function requireRepository(): SemanticSearchRepository {
  const repo = getSemanticSearchRepository()
  if (!repo) throw new SemanticSearchError('A pesquisa semântica requer uma biblioteca SQLite.', 409)
  return repo
}

function statusFor(repo: SemanticSearchRepository, worldId: string, profile: string): SemanticIndexStatus {
  const status = repo.progress(worldId, profile)
  return { ...status, available: true, modelVersion: semanticModelVersion, profile: status.enabled ? profile : undefined }
}

function requireModelVersion(version: string): void {
  if (version !== semanticModelVersion) {
    throw new SemanticSearchError('Atualize a página para usar o modelo atual da pesquisa semântica.', 409)
  }
}

function activeBatch(worldId: string, profile: string): IndexBatch | undefined {
  const now = Date.now()
  for (const [id, batch] of batches) {
    if (batch.expiresAt <= now || (id === worldId && batch.profile !== profile)) batches.delete(id)
  }
  return batches.get(worldId)
}

function prepareJob(world: World, article: SemanticArticle): IndexJob {
  const type = world.entityTypes.find((definition) => definition.id === article.entity.type)
  return {
    id: randomUUID(),
    entityId: article.entity.id,
    revision: article.revision,
    sources: extractSemanticSources(article.entity, article.content, type, authoredContentText),
  }
}

function publicJob(job: IndexJob, articleTitle: string): SemanticIndexJob {
  const sources = job.sources.map(({ source, label, text }) => ({
    text,
    context: source === 'identity' ? '' : [articleTitle, label].join('\n'),
  }))
  return { id: job.id, sources }
}

export function getSemanticIndexStatus(world: World): SemanticIndexStatus {
  const repo = getSemanticSearchRepository()
  return repo ? statusFor(repo, world.id, profileFor(world)) : unavailable
}

export function startSemanticIndex(world: World): SemanticIndexStatus {
  const repo = requireRepository()
  repo.enable(world.id)
  return statusFor(repo, world.id, profileFor(world))
}

export function claimSemanticIndexJobs(world: World, version: string) {
  requireModelVersion(version)
  const repo = requireRepository()
  const profile = profileFor(world)
  if (!repo.isEnabled(world.id)) throw new SemanticSearchError('Ative a pesquisa semântica deste mundo.', 409)
  repo.useProfile(world.id, profile)
  const jobs: SemanticIndexJob[] = []
  const batch = activeBatch(world.id, profile) ?? {
    profile, expiresAt: Date.now() + jobLifetimeMs, jobs: new Map<string, IndexJob>(),
  }
  const existing = new Map([...batch.jobs.values()].map((job) => [job.entityId, job]))
  const pending = repo.pending(world.id, profile)
  batch.jobs.clear()
  for (const article of pending) {
    const prior = existing.get(article.entity.id)
    const job = prior?.revision === article.revision ? prior : prepareJob(world, article)
    batch.jobs.set(job.id, job)
    jobs.push(publicJob(job, article.entity.title))
  }
  if (jobs.length) batches.set(world.id, batch)
  else batches.delete(world.id)
  return { jobs, profile, status: statusFor(repo, world.id, profile) }
}

function comparableText(text: string): string {
  // BERT can omit a paragraph made up entirely of whitespace and control characters.
  return text.replace(/\s+/gu, ' ').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/ +/gu, ' ').trim()
}

export function publishSemanticIndexJobs(world: World, publication: SemanticIndexPublication) {
  requireModelVersion(publication.modelVersion)
  const repo = requireRepository()
  const profile = profileFor(world)
  const batch = activeBatch(world.id, profile)
  if (publication.profile !== profile || !batch || !repo.isEnabled(world.id)) {
    throw new SemanticSearchError('O lote de indexação mudou. Solicite os registros pendentes.', 409)
  }
  const seen = new Set<string>()
  const publications = publication.jobs.map(({ id, passages }) => {
    const job = batch.jobs.get(id)
    if (!job || seen.has(id)) throw new SemanticSearchError('O lote de indexação mudou. Solicite os registros pendentes.', 409)
    seen.add(id)
    const issuedTexts = job.sources.map(({ text }) => comparableText(text))
    const chunks = passages.map(({ sourceIndex, text, vector }) => {
      const source = job.sources[sourceIndex]
      const excerpt = comparableText(text)
      if (!source || !excerpt || !issuedTexts[sourceIndex].includes(excerpt)) {
        throw new SemanticSearchError('O trecho não pertence às fontes atribuídas para indexação.', 400)
      }
      const { source: origin, pageId, label } = source
      return { source: origin, pageId, label, text, vector: Float32Array.from(vector) }
    })
    return { job, chunks }
  })

  for (const { job, chunks } of publications) {
    repo.publish(world.id, job.entityId, job.revision, profile, chunks)
    batch.jobs.delete(job.id)
  }
  if (!batch.jobs.size) batches.delete(world.id)
  return { status: statusFor(repo, world.id, profile) }
}

export function searchWorldSemantically(world: World, { modelVersion, profile, vector, limit, source, type }: SemanticSearchRequest) {
  requireModelVersion(modelVersion)
  const repo = requireRepository()
  if (type && !world.entityTypes.some(({ id }) => id === type)) {
    throw new SemanticSearchError('Escolha um tipo de registro deste mundo.', 400)
  }
  if (profile !== profileFor(world)) throw new SemanticSearchError('O perfil da pesquisa mudou. Tente novamente.', 409)
  const status = statusFor(repo, world.id, profile)
  const results = status.indexed ? repo.search(world.id, profile, Float32Array.from(vector), { limit, source, type }) : []
  return { results, status }
}
