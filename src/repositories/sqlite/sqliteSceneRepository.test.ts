import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SqliteDatabase } from './database'
import { SqliteSceneRepository } from './sqliteSceneRepository'
import { SqliteWorldRepository } from './sqliteWorldRepository'

describe('SqliteSceneRepository', () => {
  let directory: string
  let db: SqliteDatabase
  let worldId: string
  let repository: SqliteSceneRepository

  beforeEach(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'canon-sqlite-scene-'))
    db = new SqliteDatabase(path.join(directory, 'codex.sqlite'))
    worldId = new SqliteWorldRepository(db).createWorld('Mundo Teste').id
    repository = new SqliteSceneRepository(db)
  })

  afterEach(async () => {
    db.close()
    await rm(directory, { recursive: true, force: true })
  })

  it('creates, saves and updates scene metadata and background while preserving grid and canvasSnapshot', async () => {
    const locationA = crypto.randomUUID()
    const assetA = crypto.randomUUID()
    const created = await repository.createScene(worldId, {
      title: 'Taverna — Salão',
      description: 'Antes da briga',
      tags: ['social'],
      locationId: locationA,
      assetId: assetA,
      width: 1200,
      height: 800,
    })

    const saved = await repository.saveScene(worldId, created.id, {
      canvasSnapshot: { format: 'canon-scene-canvas', version: 1, shapes: [] },
      grid: { ...created.grid, enabled: true, cellSize: 90, snapTokens: true },
    })

    const locationB = crypto.randomUUID()
    const assetB = crypto.randomUUID()
    const updated = await repository.updateScene(worldId, created.id, {
      title: 'Taverna — Porão',
      description: 'Após descobrir a passagem',
      tags: ['combate', 'sessão 4'],
      locationId: locationB,
      assetId: assetB,
      width: 1920,
      height: 1080,
    })

    expect(updated.id).toBe(created.id)
    expect(updated.worldId).toBe(worldId)
    expect(updated.createdAt).toBe(created.createdAt)
    expect(updated.updatedAt >= saved.updatedAt).toBe(true)
    expect(updated.title).toBe('Taverna — Porão')
    expect(updated.description).toBe('Após descobrir a passagem')
    expect(updated.tags).toEqual(['combate', 'sessão 4'])
    expect(updated.background).toEqual({
      locationId: locationB,
      assetId: assetB,
      width: 1920,
      height: 1080,
    })
    expect(updated.grid).toEqual(saved.grid)
    expect(updated.canvasSnapshot).toEqual(saved.canvasSnapshot)

    const reloaded = await repository.getScene(worldId, created.id)
    expect(reloaded).toEqual(updated)

    const detached = await repository.updateScene(worldId, created.id, {
      title: 'Taverna — Sem Local',
      assetId: assetB,
      width: 1920,
      height: 1080,
    })
    expect(detached.background).toEqual({ assetId: assetB, width: 1920, height: 1080 })

    const standalone = await repository.createScene(worldId, {
      title: 'Estrada Deserta',
      assetId: assetA,
      width: 1200,
      height: 800,
    })
    expect(standalone.background).toEqual({ assetId: assetA, width: 1200, height: 800 })
    const duplicated = await repository.duplicateScene(worldId, standalone.id)
    expect(duplicated.background).toEqual(standalone.background)
  })

  it('throws when updating a nonexistent scene or invalid input', async () => {
    const locationId = crypto.randomUUID()
    const assetId = crypto.randomUUID()
    await expect(
      repository.updateScene(worldId, crypto.randomUUID(), {
        title: 'Inexistente',
        locationId,
        assetId,
        width: 800,
        height: 600,
      }),
    ).rejects.toThrow('Scene not found')

    const created = await repository.createScene(worldId, {
      title: 'Cena válida',
      locationId,
      assetId,
      width: 800,
      height: 600,
    })
    await expect(
      repository.updateScene(worldId, created.id, {
        title: '   ',
        locationId,
        assetId,
        width: 800,
        height: 600,
      }),
    ).rejects.toThrow()
  })
})
