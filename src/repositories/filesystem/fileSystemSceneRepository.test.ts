import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FileSystemSceneRepository } from './fileSystemSceneRepository'
import { FileSystemWorldRepository } from './fileSystemWorldRepository'

describe('FileSystemSceneRepository', () => {
  let workspace: string, worldId: string, repository: FileSystemSceneRepository
  beforeEach(async () => { workspace = await mkdtemp(path.join(tmpdir(), 'wiki-scene-test-')); process.env.WIKI_WORKSPACE_DIR = workspace; worldId = (await new FileSystemWorldRepository().listWorlds())[0].id; repository = new FileSystemSceneRepository() })
  afterEach(async () => { delete process.env.WIKI_WORKSPACE_DIR; await rm(workspace, { recursive: true, force: true }) })
  it('persists scene state and duplicates it with the same references', async () => {
    const locationId = crypto.randomUUID(), assetId = crypto.randomUUID()
    const scene = await repository.createScene(worldId, { title: 'Entrada', locationId, assetId, width: 1600, height: 900 })
    await repository.saveScene(worldId, scene.id, { canvasSnapshot: { document: { token: 'one' } }, grid: { ...scene.grid, enabled: true } })
    const copy = await repository.duplicateScene(worldId, scene.id)
    expect(copy.background).toEqual(scene.background)
    expect(copy.canvasSnapshot).toEqual({ document: { token: 'one' } })
    expect(copy.grid.enabled).toBe(true)
    expect(await repository.listScenes(worldId)).toHaveLength(2)

    const standalone = await repository.createScene(worldId, { title: 'Estrada', assetId, width: 1000, height: 700 })
    expect(standalone.background).toEqual({ assetId, width: 1000, height: 700 })
    const standaloneCopy = await repository.duplicateScene(worldId, standalone.id)
    expect(standaloneCopy.background).toEqual(standalone.background)
  })

  it('updates scene metadata and background while preserving canvasSnapshot and grid', async () => {
    const locationId = crypto.randomUUID(), assetId = crypto.randomUUID()
    const scene = await repository.createScene(worldId, { title: 'Entrada', locationId, assetId, width: 1600, height: 900 })
    const saved = await repository.saveScene(worldId, scene.id, {
      canvasSnapshot: { format: 'canon-scene-canvas', version: 1, shapes: [] },
      grid: { ...scene.grid, enabled: true, cellSize: 80 },
    })
    const nextLocationId = crypto.randomUUID(), nextAssetId = crypto.randomUUID()
    const updated = await repository.updateScene(worldId, scene.id, {
      title: 'Entrada — Noite',
      description: 'Portão trancado',
      tags: ['furtividade'],
      locationId: nextLocationId,
      assetId: nextAssetId,
      width: 1920,
      height: 1080,
    })
    expect(updated.title).toBe('Entrada — Noite')
    expect(updated.description).toBe('Portão trancado')
    expect(updated.tags).toEqual(['furtividade'])
    expect(updated.background).toEqual({ locationId: nextLocationId, assetId: nextAssetId, width: 1920, height: 1080 })
    expect(updated.canvasSnapshot).toEqual(saved.canvasSnapshot)
    expect(updated.grid).toEqual(saved.grid)
    expect(updated.createdAt).toBe(scene.createdAt)
    await expect(repository.updateScene(worldId, crypto.randomUUID(), {
      title: 'Ausente',
      locationId: nextLocationId,
      assetId: nextAssetId,
      width: 800,
      height: 600,
    })).rejects.toThrow('Scene not found')
  })
})
