import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { emptyContentDocument } from '@/domain/content/contentDocument'
import type { SemanticChunk } from '@/repositories/contracts/semanticSearchRepository'
import { SqliteDatabase } from './database'
import { SqliteSemanticSearch } from './sqliteSemanticSearch'
import { SqliteTrashRepository } from './sqliteTrash'
import { SqliteWorldRepository } from './sqliteWorldRepository'

const profile = 'modelo-exemplo:v1'
const query = Float32Array.of(1, 0)

function chunk(text: string, score: number, source: SemanticChunk['source'] = 'content'): SemanticChunk {
  return {
    source,
    pageId: source === 'content' ? 'principal' : null,
    label: source === 'content' ? 'Principal' : 'Origem',
    text,
    vector: Float32Array.of(score, Math.sqrt(1 - score * score)),
  }
}

describe('índice semântico SQLite', () => {
  let db: SqliteDatabase
  let worlds: SqliteWorldRepository
  let semantic: SqliteSemanticSearch

  beforeEach(() => {
    db = new SqliteDatabase(':memory:')
    worlds = new SqliteWorldRepository(db)
    semantic = new SqliteSemanticSearch(db)
  })

  afterEach(() => {
    db.close()
  })

  function enable(worldId: string) {
    semantic.enable(worldId)
    semantic.useProfile(worldId, profile)
  }

  async function createIndexed(worldId: string, type: string, title: string, chunks: SemanticChunk[]) {
    const entity = await worlds.createEntity(worldId, { type, title })
    const article = semantic.pending(worldId, profile).find(({ entity: pending }) => pending.id === entity.id)!
    expect(semantic.publish(worldId, entity.id, article.revision, profile, chunks)).toBe(true)
    return entity
  }

  it('filtra mundo, origem e tipo antes de escolher o melhor trecho por registro e aplicar o limite', async () => {
    const world = worlds.createWorld('Mundo de teste')
    const other = worlds.createWorld('Outro mundo de teste')
    enable(world.id)
    enable(other.id)
    await createIndexed(other.id, 'character', 'Outro mundo', [chunk('Outro mundo', 1)])
    await createIndexed(world.id, 'location', 'Outro tipo', [chunk('Outro tipo', 0.99)])
    const top = await createIndexed(world.id, 'character', 'Primeiro registro', [
      chunk('Melhor ficha', 1, 'sheet'),
      ...[0.92, 0.94, 0.96, 0.98, 0.97, 0.95].map((score) => chunk(`Trecho ${score}`, score)),
    ])
    const expectedIds = [top.id]
    for (const score of [0.8, 0.7, 0.6, 0.5, 0.4]) {
      const entity = await createIndexed(world.id, 'character', `Registro ${score}`, [chunk(`Trecho ${score}`, score)])
      expectedIds.push(entity.id)
    }

    const results = semantic.search(world.id, profile, query, { source: 'content', type: 'character', limit: 5 })
    expect(results.map(({ entityId }) => entityId)).toEqual(expectedIds.slice(0, 5))
    expect(results[0]).toMatchObject({
      title: 'Primeiro registro',
      type: 'character',
      source: 'content',
      pageId: 'principal',
      label: 'Principal',
      text: 'Trecho 0.98',
    })
    expect(results[0].score).toBeCloseTo(0.98)
  })

  it('descarta vetores obsoletos ao editar conteúdo e só publica a revisão atual', async () => {
    const world = worlds.createWorld('Mundo de teste')
    enable(world.id)
    const record = await worlds.createEntity(world.id, { type: 'character', title: 'Registro de teste' })
    const [before] = semantic.pending(world.id, profile)
    expect(semantic.publish(world.id, record.id, before.revision, profile, [chunk('Antes', 1)])).toBe(true)

    const doc = emptyContentDocument()
    await worlds.saveContent(world.id, record.id, { ...doc, pages: [{ ...doc.pages[0], title: 'Página atual' }] })

    expect(semantic.progress(world.id, profile)).toEqual({ enabled: true, active: 1, indexed: 0 })
    expect(semantic.search(world.id, profile, query, { limit: 5 })).toEqual([])
    expect(semantic.publish(world.id, record.id, before.revision, profile, [chunk('Obsoleto', 1)])).toBe(false)
    const [after] = semantic.pending(world.id, profile)
    expect(after.revision).toBeGreaterThan(before.revision)
    expect(after.content.pages[0].title).toBe('Página atual')
    expect(semantic.publish(world.id, record.id, after.revision, profile, [chunk('Atual', 0.9)])).toBe(true)
    expect(semantic.publish(world.id, record.id, before.revision, profile, [chunk('Obsoleto', 1)])).toBe(false)
    expect(semantic.search(world.id, profile, query, { limit: 5 })).toMatchObject([{ text: 'Atual' }])
    expect(semantic.pending(world.id, profile)).toEqual([])
    expect(semantic.progress(world.id, profile)).toEqual({ enabled: true, active: 1, indexed: 1 })
  })

  it('retira resultados da lixeira, reindexa restaurados e descarta seus dados derivados', async () => {
    const world = worlds.createWorld('Mundo de teste')
    const trash = new SqliteTrashRepository(db, worlds)
    enable(world.id)
    const record = await createIndexed(world.id, 'character', 'Registro de teste', [chunk('Antes', 1)])

    await worlds.deleteEntity(world.id, record.id)
    expect(semantic.search(world.id, profile, query, { limit: 5 })).toEqual([])
    expect(semantic.pending(world.id, profile)).toEqual([])
    expect(semantic.progress(world.id, profile)).toEqual({ enabled: true, active: 0, indexed: 0 })

    await trash.restoreItem(world.id, 'entity', record.id)
    expect(semantic.search(world.id, profile, query, { limit: 5 })).toEqual([])
    const [restored] = semantic.pending(world.id, profile)
    expect(restored.entity.id).toBe(record.id)
    expect(semantic.publish(world.id, record.id, restored.revision, profile, [chunk('Restaurado', 1)])).toBe(true)
    expect(semantic.search(world.id, profile, query, { limit: 5 })).toMatchObject([{ text: 'Restaurado' }])

    await worlds.deleteEntity(world.id, record.id)
    await trash.discardItem(world.id, 'entity', record.id)
    expect(semantic.pending(world.id, profile)).toEqual([])
    expect(semantic.publish(world.id, record.id, restored.revision, profile, [chunk('Ausente', 1)])).toBe(false)
    expect(db.connection.prepare('SELECT count(*) AS total FROM semantic_records').get()).toEqual({ total: 0 })
    expect(db.connection.prepare('SELECT count(*) AS total FROM semantic_chunks').get()).toEqual({ total: 0 })
  })

  it('reconstrói apenas o mundo cujo perfil de modelo mudou', async () => {
    const world = worlds.createWorld('Mundo de teste')
    const other = worlds.createWorld('Outro mundo de teste')
    expect(semantic.isEnabled(world.id)).toBe(false)
    enable(world.id)
    enable(other.id)
    const record = await createIndexed(world.id, 'character', 'Registro de teste', [chunk('Trecho v1', 1)])
    await createIndexed(other.id, 'character', 'Outro registro', [chunk('Trecho do outro mundo', 1)])

    semantic.useProfile(world.id, profile)
    expect(semantic.pending(world.id, profile)).toEqual([])
    const rebuilt = 'modelo-exemplo:v2'
    semantic.useProfile(world.id, rebuilt)
    expect(semantic.progress(world.id, rebuilt)).toEqual({ enabled: true, active: 1, indexed: 0 })
    expect(semantic.search(world.id, profile, query, { limit: 5 })).toEqual([])
    expect(semantic.search(world.id, rebuilt, query, { limit: 5 })).toEqual([])
    expect(semantic.search(other.id, profile, query, { limit: 5 })).toMatchObject([{ text: 'Trecho do outro mundo' }])
    expect(semantic.pending(world.id, profile)).toEqual([])
    const [article] = semantic.pending(world.id, rebuilt)
    expect(article.entity.id).toBe(record.id)
    expect(semantic.publish(world.id, record.id, article.revision, profile, [chunk('Perfil antigo', 1)])).toBe(false)

    const revisedChunk = { ...chunk('Trecho v2', 1), vector: Float32Array.of(1, 0, 0) }
    expect(semantic.publish(world.id, record.id, article.revision, rebuilt, [revisedChunk])).toBe(true)
    expect(semantic.search(world.id, rebuilt, revisedChunk.vector, { limit: 5 })).toMatchObject([{ text: 'Trecho v2' }])
  })
})
