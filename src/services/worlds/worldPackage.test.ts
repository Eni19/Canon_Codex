import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyContentDocument } from '@/domain/content/contentDocument'
import { readZip } from '@/lib/fs/zip'
import {
  getAssetStore,
  getBoardRepository,
  getPlaylistRepository,
  getSceneRepository,
  getWorldRepository,
} from '@/repositories'
import { createWorld, deleteWorld, WorldImportError } from './worldLibrary'
import {
  exportWorldZip,
  importWorldsFromUploadedFiles,
  importWorldsFromZip,
  WorldNotFoundError,
} from './worldPackage'

const SVG_IMAGE = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"></svg>', 'utf8')

describe('world package (export and import)', () => {
  let workspaceDir: string
  const dirsToClean: string[] = []

  beforeEach(async () => {
    workspaceDir = await mkdtemp(path.join(tmpdir(), 'codex-package-'))
    dirsToClean.push(workspaceDir)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    delete process.env.PERSISTENCE_DRIVER
    delete process.env.WIKI_WORKSPACE_DIR
    delete process.env.SQLITE_DATABASE_PATH
  })

  afterAll(async () => {
    // Wait briefly for SQLite handles from earlier temp DBs to release before cleanup on Windows.
    await Promise.all(dirsToClean.map((dir) => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }).catch(() => undefined)))
  })

  it('exports active world data to zip (excluding trash) and imports cleanly into another SQLite library', async () => {
    const sourceDb = path.join(workspaceDir, 'source.sqlite')
    const targetDb = path.join(workspaceDir, 'target.sqlite')
    vi.stubEnv('PERSISTENCE_DRIVER', 'sqlite')
    vi.stubEnv('SQLITE_DATABASE_PATH', sourceDb)

    const worldRepo = getWorldRepository()
    await worldRepo.listWorlds()
    const world = await createWorld('Mundo Sintético', 'Descrição de teste')

    const content = {
      ...emptyContentDocument(),
      pages: [{ id: 'pagina-1', title: 'Introdução', body: { type: 'doc', content: [{ type: 'paragraph' }] } }],
    }
    const hero = await worldRepo.createEntity(world.id, { type: 'character', title: 'Personagem Exemplo' }, content)
    const place = await worldRepo.createEntity(world.id, { type: 'location', title: 'Local Exemplo' })
    const trashed = await worldRepo.createEntity(world.id, { type: 'character', title: 'Registro na Lixeira' })
    await worldRepo.addRelation(world.id, hero.id, {
      sourceId: hero.id,
      targetId: place.id,
      type: 'visited',
      label: 'Passou por',
      directional: true,
    })

    const timeline = await worldRepo.createEntity(world.id, { type: 'timeline', title: 'Cronologia Exemplo' })
    const loadedTimeline = await worldRepo.getTimeline(world.id, timeline.id)
    await worldRepo.addTimelineAppearance(world.id, timeline.id, hero.id, { start: { year: 1, month: 1, day: 1 } }, loadedTimeline.updatedAt)

    const asset = await getAssetStore().importFromBuffer(world.id, SVG_IMAGE, 'emblema.svg', 'image/svg+xml')
    const trashedAsset = await getAssetStore().importFromBuffer(world.id, SVG_IMAGE, 'descartado.svg', 'image/svg+xml')
    await getAssetStore().removeAsset(world.id, trashedAsset.id)

    await getBoardRepository().createBoard(world.id, { title: 'Quadro Sintético' })
    await getSceneRepository().createScene(world.id, {
      title: 'Cena Sintética',
      locationId: place.id,
      assetId: asset.id,
      width: 16,
      height: 16,
    })
    await getPlaylistRepository().createPlaylist(world.id, { title: 'Trilha Sintética' })

    const graph = await worldRepo.getGraphSettings(world.id)
    await worldRepo.saveGraphSettings(world.id, { ...graph, positions: { [hero.id]: { x: 120, y: 240 } } })

    await worldRepo.deleteEntity(world.id, trashed.id)

    const exported = await exportWorldZip(world.id)
    expect(exported.filename).toBe('mundo-sintetico.zip')

    const zipEntries = readZip(exported.bytes)
    const entryNames = zipEntries.map((entry) => entry.name)
    expect(entryNames.some((name) => name.includes(trashed.id))).toBe(false)
    expect(entryNames.some((name) => name.includes(trashedAsset.id))).toBe(false)
    expect(entryNames.some((name) => name.startsWith(`${world.slug}/trash/`))).toBe(false)
    expect(entryNames).toContain(`${world.slug}/world.json`)
    expect(entryNames).toContain(`${world.slug}/relationship-graph.json`)

    // Switch to a fresh target SQLite library and import the zip.
    vi.stubEnv('SQLITE_DATABASE_PATH', targetDb)
    const targetRepo = getWorldRepository()
    await targetRepo.listWorlds()

    const imported = await importWorldsFromZip(exported.bytes)
    expect(imported).toHaveLength(1)
    expect(imported[0].id).toBe(world.id)
    expect(imported[0].name).toBe('Mundo Sintético')

    const importedEntities = await targetRepo.listEntities(world.id)
    expect(importedEntities.map((item) => item.id).sort()).toEqual([hero.id, place.id, timeline.id].sort())
    expect(await targetRepo.listTrashedEntities(world.id)).toEqual([])

    const importedHero = await targetRepo.getEntity(world.id, hero.id)
    expect(importedHero?.relations).toHaveLength(1)
    expect(await targetRepo.getContent(world.id, hero.id)).toMatchObject({
      pages: [{ id: 'pagina-1', title: 'Introdução' }],
    })

    const importedTimeline = await targetRepo.getTimeline(world.id, timeline.id)
    expect(importedTimeline.appearances).toHaveLength(1)

    const importedVariant = await getAssetStore().getVariant(world.id, asset.id, 'original')
    expect(Buffer.from(importedVariant!.bytes).toString('utf8')).toBe(SVG_IMAGE.toString('utf8'))

    expect(await getBoardRepository().listBoards(world.id)).toHaveLength(1)
    expect(await getSceneRepository().listScenes(world.id)).toHaveLength(1)
    expect(await getPlaylistRepository().listPlaylists(world.id)).toHaveLength(1)
    expect((await targetRepo.getGraphSettings(world.id)).positions[hero.id]).toEqual({ x: 120, y: 240 })

    // Re-importing the same world ID (active or trashed) is rejected.
    await expect(importWorldsFromZip(exported.bytes)).rejects.toThrow(WorldImportError)
    await deleteWorld(world.id)
    await expect(importWorldsFromZip(exported.bytes)).rejects.toThrow(WorldImportError)
  })

  it('imports a world from browser-uploaded folder files and rejects traversal paths', async () => {
    const sourceDb = path.join(workspaceDir, 'source.sqlite')
    const targetDb = path.join(workspaceDir, 'target.sqlite')
    vi.stubEnv('PERSISTENCE_DRIVER', 'sqlite')
    vi.stubEnv('SQLITE_DATABASE_PATH', sourceDb)

    await getWorldRepository().listWorlds()
    const world = await createWorld('Pasta Selecionada')
    const exported = await exportWorldZip(world.id)
    const entries = readZip(exported.bytes)

    vi.stubEnv('SQLITE_DATABASE_PATH', targetDb)
    await getWorldRepository().listWorlds()

    const imported = await importWorldsFromUploadedFiles(
      entries.map((entry) => ({ relativePath: entry.name, bytes: entry.data })),
    )
    expect(imported.map((item) => item.id)).toEqual([world.id])

    await expect(
      importWorldsFromUploadedFiles([{ relativePath: '../evil/world.json', bytes: new Uint8Array([1]) }]),
    ).rejects.toThrow(WorldImportError)
  })

  it('supports export and import round-trip on the filesystem driver and throws WorldNotFoundError for missing worlds', async () => {
    const fsRoot = path.join(workspaceDir, 'fs-source')
    const fsTarget = path.join(workspaceDir, 'fs-target')
    vi.stubEnv('PERSISTENCE_DRIVER', 'filesystem')
    vi.stubEnv('WIKI_WORKSPACE_DIR', fsRoot)

    await getWorldRepository().listWorlds()
    const world = await createWorld('Mundo Arquivo')
    const entity = await getWorldRepository().createEntity(world.id, { type: 'character', title: 'Viajante' })
    const trashed = await getWorldRepository().createEntity(world.id, { type: 'location', title: 'Ruína Removida' })
    await getWorldRepository().deleteEntity(world.id, trashed.id)

    const exported = await exportWorldZip(world.id)
    await expect(exportWorldZip(crypto.randomUUID())).rejects.toThrow(WorldNotFoundError)

    vi.stubEnv('WIKI_WORKSPACE_DIR', fsTarget)
    await getWorldRepository().listWorlds()
    const imported = await importWorldsFromZip(exported.bytes)
    expect(imported).toHaveLength(1)
    expect(imported[0].id).toBe(world.id)

    const entities = await getWorldRepository().listEntities(world.id)
    expect(entities.map((item) => item.id)).toEqual([entity.id])
  })
})
