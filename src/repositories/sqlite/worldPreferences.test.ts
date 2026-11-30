import { mkdtemp, rm } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDefaultWorldSeed } from '@/domain/worlds/defaultWorldSeed'
import { WORLD_SCHEMA_VERSION } from '@/domain/worlds/world'
import { SqliteDatabase } from './database'
import { migrations } from './schema'
import { SqliteWorldRepository } from './sqliteWorldRepository'

/** Preferências do Codex (mundo v27) no SQLite: a migração SQL e a gravação pelo repositório. */
describe('preferências do Codex no SQLite', () => {
  let directory: string
  let file: string

  beforeEach(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'canon-sqlite-preferencias-'))
    file = path.join(directory, 'codex.sqlite')
  })
  afterEach(async () => { await rm(directory, { recursive: true, force: true }) })

  it('dá preferências padrão a mundos v26 e os leva à versão atual', async () => {
    const world = createDefaultWorldSeed()
    const raw = new DatabaseSync(file)
    const previousVersion = 4
    raw.exec(migrations.slice(0, previousVersion).join('\n'))
    raw.prepare('INSERT INTO worlds (id, slug, document) VALUES (?, ?, ?)')
      .run(world.id, world.slug, JSON.stringify({ ...world, preferences: undefined, schemaVersion: 26 }))
    raw.exec(`PRAGMA user_version = ${previousVersion}`)
    raw.close()

    const reopened = new SqliteDatabase(file)
    const migrated = await new SqliteWorldRepository(reopened).getWorld(world.id)
    expect(migrated.preferences).toEqual({ hiddenEntityTypes: [], hiddenTools: [], plainInterfaces: [], contentOrder: [], characterAlbum: false, interactiveCatalogs: [] })
    expect(migrated.schemaVersion).toBe(WORLD_SCHEMA_VERSION)
    reopened.close()
  })

  it('grava preferências normalizadas e as mantém ao reabrir', async () => {
    const db = new SqliteDatabase(file)
    const repo = new SqliteWorldRepository(db)
    const world = repo.createWorld('Mundo')
    const saved = await repo.updateWorldPreferences(world.id, { hiddenEntityTypes: ['clue', 'clue'], hiddenTools: ['soundtrack'], plainInterfaces: ['artifact', 'character'], contentOrder: [], characterAlbum: false, interactiveCatalogs: [] })
    expect(saved.preferences).toEqual({ hiddenEntityTypes: ['clue'], hiddenTools: ['soundtrack'], plainInterfaces: ['artifact'], contentOrder: [], characterAlbum: false, interactiveCatalogs: [] })
    db.close()
    const reopened = new SqliteDatabase(file)
    expect((await new SqliteWorldRepository(reopened).getWorld(world.id)).preferences).toEqual(saved.preferences)
    reopened.close()
  })
})
