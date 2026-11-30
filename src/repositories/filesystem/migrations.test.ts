import { describe, expect, it } from 'vitest'
import { createDefaultWorldSeed } from '@/domain/worlds/defaultWorldSeed'
import { ContentDocumentSchema } from '@/domain/content/contentDocument'
import { WORLD_SCHEMA_VERSION, WorldSchema } from '@/domain/worlds/world'
import { createDefaultCalendar } from '@/domain/worlds/calendar'
import { migrateToLatest } from '@/lib/migrations/registry'
import { contentMigrations, entityMigrations, worldMigrations } from './migrations'

describe('character profile migration', () => {
  it('adds an empty moon list to a v21 world without changing its calendar', () => {
    const world = createDefaultWorldSeed()
    const { calendarMoons: _calendarMoons, ...legacy } = world
    expect(_calendarMoons).toEqual([])
    const migrated = WorldSchema.parse(migrateToLatest(worldMigrations, { ...legacy, schemaVersion: 21 }))
    expect(migrated.calendarMoons).toEqual([])
    expect(migrated.calendar).toEqual(world.calendar)
    expect(migrated.schemaVersion).toBe(WORLD_SCHEMA_VERSION)
    expect(migrated.calendarSeasons).toEqual([])
    expect(migrated.campaignToday).toBeNull()
    expect(migrated.calendarLandmarks).toEqual({ categories: [], landmarks: [] })
    expect(migrated.calendarAppearance).toEqual({ activeTheme: 'codex', customThemes: [] })
  })

  it('preserves lunar data while adding the v23 calendar sections', () => {
    const world = createDefaultWorldSeed()
    const moon = { id: 'lua', name: 'Lua', color: '#aabbcc', cycleDays: 28, newMoon: { year: 0, month: 1, day: 1 } }
    const legacy = { ...world, calendarMoons: [moon], schemaVersion: 22 }
    const migrated = WorldSchema.parse(migrateToLatest(worldMigrations, legacy))
    expect(migrated.calendarMoons).toEqual([moon])
    expect(migrated.calendar).toEqual(world.calendar)
    expect(migrated.calendarAppearance.activeTheme).toBe('codex')
    expect(migrated.campaignToday).toBeNull()
  })
  it('atribui escalas mínimas por tipo ao migrar um mundo v18', () => {
    const world = createDefaultWorldSeed()
    const legacy = { ...world } as Partial<typeof world>
    delete legacy.timelineScaleDefaults
    const migrated = WorldSchema.parse(migrateToLatest(worldMigrations, { ...legacy, schemaVersion: 18 }))
    expect(migrated.timelineScaleDefaults).toEqual(world.timelineScaleDefaults)
    expect(migrated.timelineScaleDefaults.event).toBe('year')
    expect(migrated.timelineScaleDefaults.character).toBe('month')
  })
  it('adds the optional origin link without inventing an Event for existing worlds', () => {
    const world = createDefaultWorldSeed()
    const migrated = WorldSchema.parse(migrateToLatest(worldMigrations, { ...world, schemaVersion: 17 }))
    expect(migrated.schemaVersion).toBe(WORLD_SCHEMA_VERSION)
    expect(migrated.originEventId).toBeUndefined()
    expect(migrated.calendar).toEqual(world.calendar)
  })
  it('adds the profile field to existing worlds without changing other definitions', () => {
    const world = createDefaultWorldSeed()
    const legacy = {
      ...world,
      schemaVersion: 1,
      entityTypes: world.entityTypes.map((type) => ({
        ...type,
        properties: type.properties.filter((property) => property.key !== 'profile'),
      })),
    }
    const migrated = WorldSchema.parse(migrateToLatest(worldMigrations, legacy))
    expect(migrated).toEqual(world)
  })

  it('preserves an existing custom profile definition in the v1→v2 step', () => {
    // A copy: the seed shares objects between calls, so mutating it would leak into other tests.
    const world = structuredClone(createDefaultWorldSeed())
    const custom = { key: 'profile', label: 'Perfil', kind: 'enum' as const, options: ['Analista'] }
    const character = world.entityTypes.find((type) => type.id === 'character')!
    character.properties.unshift(custom)
    const step = worldMigrations.migrations[1]({ ...world, schemaVersion: 1 }) as typeof world
    const profiles = step.entityTypes.find((type) => type.id === 'character')!.properties.filter((property) => property.key === 'profile')
    expect(profiles).toEqual([custom])
  })
})

describe('content pages migration', () => {
  it('moves legacy text into the first content page', () => {
    const body = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'História' }] }] }
    const migrated = ContentDocumentSchema.parse(migrateToLatest(contentMigrations, {
      format: 'tiptap-json', schemaVersion: 1, body,
    }))
    expect(migrated).toEqual({
      format: 'tiptap-json', schemaVersion: 2,
      pages: [{ id: 'principal', title: 'Principal', body }],
    })
  })
})
describe('tale catalog migration', () => {
  it('renames the category and adds literary fields to existing worlds', () => {
    const world = createDefaultWorldSeed()
    const legacy = {
      ...world,
      schemaVersion: 11,
      entityTypes: world.entityTypes.map((type) => type.id === 'tale' ? {
        ...type,
        label: 'Conto ou Lenda',
        pluralLabel: 'Contos e Lendas',
        properties: type.properties.filter((property) => ['taleType', 'culture', 'period', 'narrator'].includes(property.key)),
      } : type),
    }

    const migrated = WorldSchema.parse(migrateToLatest(worldMigrations, legacy))
    const tale = migrated.entityTypes.find((type) => type.id === 'tale')!

    expect(migrated.schemaVersion).toBe(WORLD_SCHEMA_VERSION)
    expect(tale.label).toBe('Conto')
    expect(tale.pluralLabel).toBe('Contos')
    expect(tale.properties.map((property) => property.key)).toEqual(expect.arrayContaining([
      'subtitle', 'taleType', 'period', 'setting', 'characters', 'openingLayout', 'notes',
    ]))
  })
})
describe('concept reference manual migration', () => {
  it('keeps only the neutral reference fields in existing worlds', () => {
    const world = createDefaultWorldSeed()
    const legacy = {
      ...world,
      schemaVersion: 12,
      entityTypes: world.entityTypes.map((type) => type.id === 'concept' ? {
        ...type,
        properties: [{ key: 'category', label: 'Categoria personalizada', kind: 'text' as const }],
      } : type),
    }

    const migrated = WorldSchema.parse(migrateToLatest(worldMigrations, legacy))
    const concept = migrated.entityTypes.find((type) => type.id === 'concept')!

    expect(migrated.schemaVersion).toBe(WORLD_SCHEMA_VERSION)
    expect(concept.properties.find((property) => property.key === 'category')?.label).toBe('Categoria personalizada')
    expect(concept.properties.map((property) => property.key)).toEqual(['category', 'summary'])
    expect(concept.properties.find((property) => property.key === 'summary')?.label).toBe('Subtítulo ou resumo')
  })
})
describe('concept block migration', () => {
  it('converts sketchbook blocks into reference manual sections', () => {
    const migrated = migrateToLatest(entityMigrations, {
      type: 'concept',
      schemaVersion: 3,
      properties: {
        conceptBlocks: [
          { id: 'a', type: 'definition', title: 'Definição', body: 'Texto' },
          { id: 'b', type: 'rule', title: 'Regras', body: 'Regra' },
          { id: 'c', type: 'question', title: 'Dúvida', body: 'Questão' },
        ],
      },
    })

    expect(migrated.schemaVersion).toBe(4)
    expect((migrated.properties as { conceptBlocks: Array<{ type: string }> }).conceptBlocks.map((block) => block.type)).toEqual([
      'overview', 'rules', 'notes',
    ])
  })
})
describe('world reference areas migration', () => {
  it('hides investigation catalogs and adds species plus natural sciences', () => {
    const world = createDefaultWorldSeed()
    const legacy = {
      ...world,
      schemaVersion: 14,
      entityTypes: world.entityTypes
        .filter((type) => type.id !== 'species' && type.id !== 'naturalScience')
        .map((type) => type.id === 'phenomenon' ? { ...type, showInSidebar: true } : type),
    }

    const migrated = WorldSchema.parse(migrateToLatest(worldMigrations, legacy))
    const species = migrated.entityTypes.find((type) => type.id === 'species')
    const naturalScience = migrated.entityTypes.find((type) => type.id === 'naturalScience')

    expect(migrated.schemaVersion).toBe(WORLD_SCHEMA_VERSION)
    for (const id of ['case', 'clue', 'phenomenon']) {
      expect(migrated.entityTypes.find((type) => type.id === id)?.showInSidebar).toBe(false)
    }
    expect(species?.properties.find((property) => property.key === 'recordKind')?.options).toEqual(['Espécie', 'Povo / Cultura'])
    expect(naturalScience?.properties.find((property) => property.key === 'discipline')?.options).toEqual(['Natureza', 'Medicina'])
  })
})

describe('world calendar migration', () => {
  it('adds calendar and timeline defaults to a v16 world created on main', () => {
    const world = createDefaultWorldSeed()
    const legacy = { ...world, schemaVersion: 16, calendar: undefined, timelineScaleDefaults: undefined }

    const migrated = WorldSchema.parse(migrateToLatest(worldMigrations, legacy))

    expect(migrated).toEqual(world)
  })

  it('adds the conventional calendar to a legacy world without changing its entity catalog', () => {
    const world = createDefaultWorldSeed()
    const legacy = { ...world, schemaVersion: 15, calendar: undefined }

    const migrated = WorldSchema.parse(migrateToLatest(worldMigrations, legacy))

    expect(migrated.schemaVersion).toBe(WORLD_SCHEMA_VERSION)
    expect(migrated.calendar).toEqual(createDefaultCalendar())
    expect(migrated.entityTypes).toEqual(world.entityTypes)
  })

  it('keeps a customized calendar when an older world is read', () => {
    const world = createDefaultWorldSeed()
    const customized = { ...world.calendar, hoursPerDay: 30 }
    const migrated = WorldSchema.parse(migrateToLatest(worldMigrations, { ...world, schemaVersion: 15, calendar: customized }))

    expect(migrated.calendar.hoursPerDay).toBe(30)
  })

  it('upgrades the legacy Gregorian leap rule without changing custom rules', () => {
    const world = createDefaultWorldSeed()
    const legacy = {
      ...world,
      schemaVersion: 16,
      calendar: {
        ...world.calendar,
        weekdayOffset: undefined,
        intercalaryRules: [
          { ...world.calendar.intercalaryRules[0], extendsMonth: undefined },
          { id: 'custom-extra', name: 'Extra', month: 5, everyYears: 3, yearOffset: 0 },
        ],
      },
    }

    const migrated = WorldSchema.parse(migrateToLatest(worldMigrations, legacy))

    expect(migrated.schemaVersion).toBe(WORLD_SCHEMA_VERSION)
    expect(migrated.calendar.weekdayOffset).toBe(6)
    expect(migrated.calendar.intercalaryRules[0].extendsMonth).toBe(true)
    expect(migrated.calendar.intercalaryRules[1].extendsMonth).toBe(false)
    expect(migrated.calendar.intercalaryRules[1].name).toBe('Extra')
  })
})
describe('codex preferences migration (v27)', () => {
  it('adds preferences with everything visible and interactive', () => {
    const world: Record<string, unknown> = { ...createDefaultWorldSeed(), schemaVersion: 26 }
    delete world.preferences
    const migrated = WorldSchema.parse(migrateToLatest(worldMigrations, world))
    expect(migrated.preferences).toEqual({ hiddenEntityTypes: [], hiddenTools: [], plainInterfaces: [], contentOrder: [], characterAlbum: false, interactiveCatalogs: [] })
    expect(migrated.schemaVersion).toBe(WORLD_SCHEMA_VERSION)
  })
})

describe('object fields migration (v26)', () => {
  it('drops registration number and materials from the artifact type only', () => {
    const world = createDefaultWorldSeed()
    const extra = [{ key: 'registrationNumber', label: 'Número de registro', kind: 'text' as const }, { key: 'materials', label: 'Materiais', kind: 'tags' as const }]
    const legacy = {
      ...world,
      schemaVersion: 25,
      entityTypes: world.entityTypes.map((type) => type.id === 'artifact' || type.id === 'concept' ? { ...type, properties: [...extra, ...type.properties] } : type),
    }
    const migrated = WorldSchema.parse(migrateToLatest(worldMigrations, legacy))
    const keys = (id: string) => migrated.entityTypes.find((type) => type.id === id)!.properties.map((property) => property.key)
    expect(keys('artifact')).toEqual(world.entityTypes.find((type) => type.id === 'artifact')!.properties.map((property) => property.key))
    expect(keys('concept')).toContain('materials')
    expect(migrated.schemaVersion).toBe(WORLD_SCHEMA_VERSION)
  })
})

describe('object labels migration (v25)', () => {
  it('renames the default artifact labels and keeps customized ones', () => {
    const world = createDefaultWorldSeed()
    const legacy = (label: string, pluralLabel: string) => ({
      ...world,
      schemaVersion: 24,
      entityTypes: world.entityTypes.map((type) => type.id === 'artifact' ? { ...type, label, pluralLabel } : type),
    })
    const artifact = (data: Record<string, unknown>) => WorldSchema.parse(migrateToLatest(worldMigrations, data)).entityTypes.find((type) => type.id === 'artifact')!
    expect(artifact(legacy('Objeto / Artefato', 'Objetos / Artefatos'))).toMatchObject({ label: 'Objeto', pluralLabel: 'Objetos' })
    expect(artifact(legacy('Relíquia', 'Objetos / Artefatos'))).toMatchObject({ label: 'Relíquia', pluralLabel: 'Objetos' })
    expect(WorldSchema.parse(migrateToLatest(worldMigrations, legacy('Objeto / Artefato', 'Objetos / Artefatos'))).schemaVersion).toBe(WORLD_SCHEMA_VERSION)
  })
})

describe('card picker reference cleanup migration', () => {
  it('drops the unused location fields and makes leaders come from members', () => {
    const world = createDefaultWorldSeed()
    const legacy = {
      ...world,
      schemaVersion: 19,
      entityTypes: world.entityTypes.map((type) => {
        if (type.id === 'character') return { ...type, properties: [...type.properties, { key: 'originLocation', label: 'Local de origem', kind: 'reference' as const, refType: 'location' }] }
        if (type.id === 'event') return { ...type, properties: [...type.properties, { key: 'relatedLocations', label: 'Outros locais', kind: 'referenceList' as const, refType: 'location' }] }
        if (type.id === 'organization') {
          const leaders = { ...type.properties.find((property) => property.key === 'leaders')!, optionsFrom: undefined }
          const members = type.properties.find((property) => property.key === 'members')!
          return { ...type, properties: [...type.properties.filter((property) => property.key !== 'leaders' && property.key !== 'members'), leaders, members] }
        }
        return type
      }),
    }

    const migrated = WorldSchema.parse(migrateToLatest(worldMigrations, legacy))
    const keys = (id: string) => migrated.entityTypes.find((type) => type.id === id)!.properties.map((property) => property.key)

    expect(migrated.schemaVersion).toBe(WORLD_SCHEMA_VERSION)
    expect(keys('character')).not.toContain('originLocation')
    expect(keys('event')).not.toContain('relatedLocations')
    expect(keys('organization').indexOf('members')).toBeLessThan(keys('organization').indexOf('leaders'))
    expect(migrated.entityTypes.find((type) => type.id === 'organization')!.properties.find((property) => property.key === 'leaders')?.optionsFrom).toBe('members')
  })

  it('removes profile and first appearance from the character type', () => {
    const world = createDefaultWorldSeed()
    const legacy = {
      ...world,
      schemaVersion: 20,
      entityTypes: world.entityTypes.map((type) => type.id === 'character'
        ? { ...type, properties: [{ key: 'profile', label: 'Perfil', kind: 'text' as const }, ...type.properties, { key: 'firstAppearance', label: 'Primeira aparição', kind: 'reference' as const, refType: 'document' }] }
        : type),
    }

    const migrated = WorldSchema.parse(migrateToLatest(worldMigrations, legacy))
    const character = migrated.entityTypes.find((type) => type.id === 'character')!

    expect(migrated.schemaVersion).toBe(WORLD_SCHEMA_VERSION)
    expect(character.properties.map((property) => property.key)).toEqual(world.entityTypes.find((type) => type.id === 'character')!.properties.map((property) => property.key))
    expect(migrated.entityTypes.find((type) => type.id === 'document')).toEqual(world.entityTypes.find((type) => type.id === 'document'))
  })
})
