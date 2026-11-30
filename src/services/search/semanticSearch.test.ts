import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { semanticModelVersion, semanticVectorDimensions } from '@/domain/search/semanticSearch'
import { SqliteDatabase } from '@/repositories/sqlite/database'
import { SqliteSemanticSearch } from '@/repositories/sqlite/sqliteSemanticSearch'
import { SqliteWorldRepository } from '@/repositories/sqlite/sqliteWorldRepository'

const repository = vi.hoisted(() => vi.fn())
vi.mock('@/repositories', () => ({ getSemanticSearchRepository: repository }))

import { claimSemanticIndexJobs, publishSemanticIndexJobs, searchWorldSemantically, startSemanticIndex } from './semanticSearch'

const vector = [1, ...Array<number>(semanticVectorDimensions - 1).fill(0)]

describe('indexação semântica iniciada no navegador', () => {
  let db: SqliteDatabase
  let worlds: SqliteWorldRepository

  beforeEach(() => {
    db = new SqliteDatabase(':memory:')
    worlds = new SqliteWorldRepository(db)
    repository.mockReturnValue(new SqliteSemanticSearch(db))
  })

  afterEach(() => db.close())

  it('retoma o lote pendente, guarda a origem do servidor e pesquisa pelo vetor', async () => {
    const world = worlds.createWorld('Mundo de teste')
    const record = await worlds.createEntity(world.id, { type: 'character', title: 'Guardiã da ponte' })
    startSemanticIndex(world)
    const batch = claimSemanticIndexJobs(world, semanticModelVersion)
    expect(batch.status).toMatchObject({ indexed: 0, active: 1, modelVersion: semanticModelVersion })
    expect(claimSemanticIndexJobs(world, semanticModelVersion).jobs).toEqual(batch.jobs)
    const [{ id }] = batch.jobs
    const request = { worldId: world.id, modelVersion: semanticModelVersion, profile: batch.profile }
    const data = { ...request, jobs: [{ id, passages: [{ sourceIndex: 0, text: record.title, vector }] }] }
    expect(publishSemanticIndexJobs(world, data).status.indexed).toBe(1)
    expect(() => publishSemanticIndexJobs(world, data)).toThrow(expect.objectContaining({ status: 409 }))
    expect(claimSemanticIndexJobs(world, semanticModelVersion).jobs).toEqual([])
    const query = { ...request, vector, limit: 10 } as const
    expect(searchWorldSemantically(world, { ...query, source: 'content' }).results).toEqual([])
    expect(searchWorldSemantically(world, { ...query, source: 'identity' }).results).toMatchObject([
      { entityId: record.id, text: record.title, source: 'identity', pageId: null, score: 1 },
    ])
  })

  it('rejeita texto estranho, perfis incompatíveis e trabalhos com revisão vencida', async () => {
    const world = worlds.createWorld('Mundo de teste')
    const record = await worlds.createEntity(world.id, { type: 'character', title: 'Guardiã da ponte' })
    startSemanticIndex(world)
    expect(() => claimSemanticIndexJobs(world, 'modelo-anterior')).toThrow(expect.objectContaining({ status: 409 }))
    const { jobs: [{ id }], profile } = claimSemanticIndexJobs(world, semanticModelVersion)
    const request = { worldId: world.id, modelVersion: semanticModelVersion, profile }
    const submission = (text: string) => ({ ...request, jobs: [{ id, passages: [{ sourceIndex: 0, text, vector }] }] })
    expect(() => publishSemanticIndexJobs(world, submission('Texto de outro registro')))
      .toThrow(expect.objectContaining({ status: 400 }))
    expect(() => publishSemanticIndexJobs(world, { ...submission(record.title), profile: 'a'.repeat(64) }))
      .toThrow(expect.objectContaining({ status: 409 }))
    await worlds.updateEntity(world.id, record.id, { title: 'Guardiã da muralha' })
    expect(publishSemanticIndexJobs(world, submission(record.title)).status.indexed).toBe(0)
    expect(claimSemanticIndexJobs(world, semanticModelVersion).jobs).toEqual([
      { id: expect.not.stringMatching(id), sources: [{ text: 'Guardiã da muralha', context: '' }] },
    ])
  })
})
