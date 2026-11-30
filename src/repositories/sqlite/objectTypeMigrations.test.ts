import { mkdtemp, rm } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDefaultWorldSeed } from '@/domain/worlds/defaultWorldSeed'
import { WORLD_SCHEMA_VERSION } from '@/domain/worlds/world'
import { SqliteDatabase } from './database'
import { migrations } from './schema'
import { SqliteWorldRepository } from './sqliteWorldRepository'

/**
 * Banco criado antes do mundo v25: os mundos guardam o tipo `artifact` como "Objeto / Artefato".
 * Ao abrir com a versão nova, o nome padrão muda para "Objeto" e um nome personalizado fica.
 */
describe('migrações SQLite da ficha de Objetos', () => {
  let directory: string
  let file: string

  beforeEach(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'canon-sqlite-objetos-'))
    file = path.join(directory, 'codex.sqlite')
  })
  afterEach(async () => { await rm(directory, { recursive: true, force: true }) })

  it('renomeia o tipo padrão, tira registro e materiais e sobe o mundo para a versão atual', async () => {
    const seed = createDefaultWorldSeed()
    const standard = { ...seed, id: randomUUID(), slug: 'padrao', name: 'Mundo padrão' }
    const custom = { ...seed, id: randomUUID(), slug: 'personalizado', name: 'Mundo personalizado' }
    const raw = new DatabaseSync(file)
    const previousVersion = 2
    raw.exec(migrations.slice(0, previousVersion).join('\n'))
    const fields = [{ key: 'registrationNumber', label: 'Número de registro', kind: 'text' }, { key: 'materials', label: 'Materiais', kind: 'tags' }]
    const insert = raw.prepare('INSERT INTO worlds (id, slug, document) VALUES (?, ?, ?)')
    for (const world of [standard, custom]) {
      const label = world.id === custom.id
        ? { label: 'Relíquia', pluralLabel: 'Relíquias' }
        : { label: 'Objeto / Artefato', pluralLabel: 'Objetos / Artefatos' }
      const entityTypes = world.entityTypes.map((type) => type.id !== 'artifact' ? type
        : { ...type, ...label, properties: [fields[0], ...type.properties, fields[1]] })
      const document = { ...world, entityTypes, schemaVersion: 24, preferences: undefined }
      insert.run(world.id, world.slug, JSON.stringify(document))
    }
    raw.exec(`PRAGMA user_version = ${previousVersion}`)
    raw.close()

    const reopened = new SqliteDatabase(file)
    const after = new SqliteWorldRepository(reopened)
    const type = async (id: string) => (await after.getWorld(id)).entityTypes.find((item) => item.id === 'artifact')!
    expect(await type(standard.id)).toMatchObject({ label: 'Objeto', pluralLabel: 'Objetos' })
    expect(await type(custom.id)).toMatchObject({ label: 'Relíquia', pluralLabel: 'Relíquias' })
    const keys = (await type(standard.id)).properties.map((property) => property.key)
    expect(keys).not.toContain('registrationNumber')
    expect(keys).not.toContain('materials')
    expect(keys).toEqual(createDefaultWorldSeed().entityTypes.find((item) => item.id === 'artifact')!.properties.map((property) => property.key))
    expect((await after.getWorld(standard.id)).schemaVersion).toBe(WORLD_SCHEMA_VERSION)
    reopened.close()
  })

  it('recupera as propriedades de Objeto já gravadas como string', async () => {
    const world = createDefaultWorldSeed()
    const raw = new DatabaseSync(file)
    raw.exec(migrations.slice(0, 5).join('\n'))
    const entityTypes = world.entityTypes.map((type) => type.id === 'artifact'
      ? { ...type, properties: JSON.stringify(type.properties) }
      : type)
    raw.prepare('INSERT INTO worlds (id, slug, document) VALUES (?, ?, ?)')
      .run(world.id, world.slug, JSON.stringify({ ...world, entityTypes }))
    raw.exec('PRAGMA user_version = 5')
    raw.close()

    const reopened = new SqliteDatabase(file)
    const migrated = await new SqliteWorldRepository(reopened).getWorld(world.id)
    expect(migrated.entityTypes).toEqual(world.entityTypes)
    reopened.close()
  })
})
