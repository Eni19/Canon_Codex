import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  ConcurrentModificationError,
  EntityNotFoundError,
  FileSystemWorldRepository,
} from '@/repositories/filesystem/fileSystemWorldRepository'
import { getEntityMetadataPath, getTrashDir } from '@/lib/fs/paths'
import { parseEntityForm } from '@/services/entities/parseEntityForm'
import { projectAgenda } from '@/domain/worlds/calendar-agenda'

describe('FileSystemWorldRepository', () => {
  let workspaceDir: string
  let repo: FileSystemWorldRepository
  let worldId: string

  beforeEach(async () => {
    workspaceDir = await mkdtemp(path.join(tmpdir(), 'wiki-repo-test-'))
    process.env.WIKI_WORKSPACE_DIR = workspaceDir
    repo = new FileSystemWorldRepository()
    const [world] = await repo.listWorlds()
    worldId = world.id
  })

  afterEach(async () => {
    delete process.env.WIKI_WORKSPACE_DIR
    await rm(workspaceDir, { recursive: true, force: true })
  })

  it('saves codex preferences normalized against the world types', async () => {
    const saved = await repo.updateWorldPreferences(worldId, { hiddenEntityTypes: ['event', 'removido'], hiddenTools: ['scenes'], plainInterfaces: ['organization', 'event'], contentOrder: [], characterAlbum: false, interactiveCatalogs: [] })
    expect(saved.preferences).toEqual({ hiddenEntityTypes: ['event'], hiddenTools: ['scenes'], plainInterfaces: ['organization'], contentOrder: [], characterAlbum: false, interactiveCatalogs: [] })
    expect((await repo.getWorld(worldId)).preferences).toEqual(saved.preferences)
  })

  it('seeds a default world with all preconfigured entity types', async () => {
    const worlds = await repo.listWorlds()
    expect(worlds).toHaveLength(1)
    expect(worlds[0].entityTypes).toHaveLength(17)
    expect(worlds[0].entityTypes.map((type) => type.id)).toEqual(expect.arrayContaining(['character', 'tale', 'cosmology', 'species', 'naturalScience']))
  })

  it('creates, edits and reopens the seven optional fields using the form parser', async () => {
    const world = await repo.getWorld(worldId)
    const evidence = await repo.createEntity(worldId, { type: 'evidence', title: 'Fotografia' })
    const other = await repo.createEntity(worldId, { type: 'evidence', title: 'Carta' })
    for (const [typeId, key] of [
      ['character', 'currentGoal'], ['case', 'centralQuestion'], ['event', 'consequences'],
      ['creature', 'typicalBehavior'], ['phenomenon', 'manifestationConditions'],
      ['artifact', 'knownEffect'], ['clue', 'associatedEvidence'],
    ]) {
      const type = world.entityTypes.find((candidate) => candidate.id === typeId)!
      const form = new FormData()
      form.set('title', 'Ficha de teste')
      const isList = typeId === 'clue'
      form.set(key, isList ? evidence.id : 'Inicial')
      const initial = parseEntityForm(type, form, world.calendar)
      const created = await repo.createEntity(worldId, { type: typeId, title: initial.title, properties: initial.properties })
      expect((await repo.getEntity(worldId, created.id))?.properties[key]).toEqual(isList ? [evidence.id] : 'Inicial')
      if (isList) form.append(key, other.id)
      else form.set(key, 'Revisado')
      const edited = parseEntityForm(type, form, world.calendar)
      await repo.updateEntity(worldId, created.id, { properties: edited.properties })
      expect((await repo.getEntity(worldId, created.id))?.properties[key]).toEqual(isList ? [evidence.id, other.id] : 'Revisado')
    }
  })

  it('reports a world folder without metadata while keeping other worlds usable and files intact', async () => {
    const broken = path.join(workspaceDir, 'worlds', 'incompleto')
    await mkdir(broken)
    await writeFile(path.join(broken, 'sentinela.txt'), 'dados sintéticos')
    expect((await repo.listWorlds()).map((world) => world.id)).toContain(worldId)
    expect(await repo.listMissingWorldMetadata()).toEqual(['incompleto'])
    expect(await readFile(path.join(broken, 'sentinela.txt'), 'utf8')).toBe('dados sintéticos')
    expect(await readdir(broken)).toEqual(['sentinela.txt'])
  })

  it('keeps an incomplete only world unavailable without creating a replacement', async () => {
    const folder = path.join(workspaceDir, 'worlds', 'paranormal')
    await rm(path.join(folder, 'world.json'))
    await writeFile(path.join(folder, 'sentinela.txt'), 'dados sintéticos')
    expect(await repo.listWorlds()).toEqual([])
    expect(await repo.listMissingWorldMetadata()).toEqual(['paranormal'])
    expect(await readdir(folder)).toEqual(['sentinela.txt'])
  })

  it('creates and reads back an entity', async () => {
    const created = await repo.createEntity(worldId, {
      type: 'character',
      title: 'Amadeus Klein',
      aliases: ['Klein'],
      tags: ['investigador'],
      properties: { species: 'Humano' },
    })

    expect(created.id).toBeTruthy()
    expect(created.slug).toBe('amadeus-klein')
    expect(created.relations).toEqual([])

    const fetched = await repo.getEntity(worldId, created.id)
    expect(fetched).toEqual(created)
  })

  it('reconciles the agenda after external edits, redating and deletion', async () => {
    const [world] = await repo.listWorlds()
    const initialDate = { start: { year: 0, month: 1, day: 1 } }
    const nextDate = { start: { year: 0, month: 2, day: 2 } }
    const event = await repo.createEntity(worldId, { type: 'event', title: 'Encontro', properties: { eventDate: initialDate } })
    await repo.createEntity(worldId, { type: 'character', title: 'Observador' })
    const month = async (number: number) => projectAgenda(world.calendar, 0, number, await repo.listCalendarAgenda(worldId))

    expect(await month(1)).toMatchObject([{ id: event.id, title: 'Encontro' }])
    await repo.updateEntity(worldId, event.id, { properties: { eventDate: nextDate } })
    expect(await month(1)).toEqual([])
    expect(await month(2)).toMatchObject([{ id: event.id }])

    const worldDir = (await readdir(path.join(workspaceDir, 'worlds')))[0]
    await writeFile(getEntityMetadataPath(worldDir, event.id), JSON.stringify({ ...event, title: 'Encontro importado', properties: { eventDate: nextDate } }))
    expect(await month(2)).toMatchObject([{ id: event.id, title: 'Encontro importado' }])

    await repo.deleteEntity(worldId, event.id)
    expect(await month(2)).toEqual([])
  })

  it('reopens event and organization dates stored in the world calendar format', async () => {
    const event = await repo.createEntity(worldId, {
      type: 'event',
      title: 'Abertura do portal',
      properties: { eventDate: { start: { year: 0, month: 1, day: 1, approximate: true } } },
    })
    const organization = await repo.createEntity(worldId, {
      type: 'organization',
      title: 'Ordem sintética',
      properties: { founded: { start: { year: -1, month: 2, approximate: true } } },
    })

    expect(await repo.getEntity(worldId, event.id)).toMatchObject({
      type: 'event',
      properties: { eventDate: { start: { year: 0, month: 1, day: 1, approximate: true } } },
    })
    expect(await repo.getEntity(worldId, organization.id)).toMatchObject({
      type: 'organization',
      properties: { founded: { start: { year: -1, month: 2, approximate: true } } },
    })
  })

  it('round-trips an independent intercalary date in an event and its timeline appearance', async () => {
    const world = await repo.getWorld(worldId)
    const calendar = { ...world.calendar, intercalaryRules: [...world.calendar.intercalaryRules, { id: 'festival', name: 'Festival', month: 12, everyYears: 1, yearOffset: 0, extendsMonth: false }] }
    await repo.updateCalendar(worldId, calendar)
    const date = { start: { year: 0, intercalaryRuleId: 'festival' } }
    const event = await repo.createEntity(worldId, { type: 'event', title: 'Evento sintético', properties: { eventDate: date } })
    const timeline = await repo.createEntity(worldId, { type: 'timeline', title: 'Linha sintética' })
    const current = await repo.getTimeline(worldId, timeline.id)
    await repo.addTimelineAppearance(worldId, timeline.id, event.id, date, current.updatedAt)
    expect((await repo.getEntity(worldId, event.id))?.properties.eventDate).toEqual(date)
    expect((await repo.getTimeline(worldId, timeline.id)).appearances[0].date).toEqual(date)
  })

  it('round-trips one calendar per world without leaking changes between worlds', async () => {
    const second = await repo.updateCalendar(worldId, {
      ...(await repo.getWorld(worldId)).calendar,
      hoursPerDay: 30,
      origin: { name: 'Marco Sintético', month: 3, day: 4 },
    })

    expect(second.calendar.hoursPerDay).toBe(30)
    expect((await repo.getWorld(worldId)).calendar.origin.name).toBe('Marco Sintético')
  })

  it('saves moons per world, detects stale edits and protects calendar dates', async () => {
    const world = await repo.getWorld(worldId)
    const moon = { id: 'lua-sintetica', name: 'Lua sintética', color: '#aabbcc', cycleDays: 29.5, newMoon: { year: 0, month: 1, day: 1 } }
    const expectedMoons = JSON.stringify(world.calendarMoons)
    const expectedCalendar = JSON.stringify(world.calendar)
    await repo.updateCalendarMoons(worldId, [moon], expectedMoons, expectedCalendar)
    expect((await repo.getWorld(worldId)).calendarMoons).toEqual([moon])
    await expect(repo.updateCalendarMoons(worldId, [], expectedMoons, expectedCalendar)).rejects.toThrow('mudaram')
    await expect(repo.updateCalendar(worldId, { ...world.calendar, months: world.calendar.months.map((month, i) => i ? month : { ...month, length: 30 }) })).rejects.toThrow('luas configuradas')
    await expect(repo.updateCalendarMoons(worldId, [{ ...moon, newMoon: { year: 1, month: 2, day: 30 } }], JSON.stringify([moon]), expectedCalendar)).rejects.toThrow('não existe')
    await repo.updateCalendarMoons(worldId, [], JSON.stringify([moon]), expectedCalendar)
    expect((await repo.getWorld(worldId)).calendarMoons).toEqual([])
  })

  it('validates and saves seasons and an intercalary campaign date with independent conflict checks', async () => {
    const original = await repo.getWorld(worldId)
    const calendar = { ...original.calendar, intercalaryRules: [...original.calendar.intercalaryRules, { id: 'festival', name: 'Festival', month: 12, everyYears: 1, yearOffset: 0, extendsMonth: false }] }
    await repo.updateCalendar(worldId, calendar)
    const expectedCalendar = JSON.stringify(calendar)
    const seasons = [{ id: 'winter', name: 'Inverno', color: '#aabbcc', start: { month: 12, day: 1 } }]
    await repo.updateCalendarSeasons(worldId, seasons, '[]', expectedCalendar)
    await expect(repo.updateCalendarSeasons(worldId, [], '[]', expectedCalendar)).rejects.toThrow('mudaram')
    const today = { year: 0, intercalaryRuleId: 'festival' }
    await repo.updateCampaignToday(worldId, today, 'null', expectedCalendar)
    await expect(repo.updateCampaignToday(worldId, null, 'null', expectedCalendar)).rejects.toThrow('mudou')
    expect((await repo.getWorld(worldId))).toMatchObject({ calendarSeasons: seasons, campaignToday: today })
    const changed = { ...calendar, months: calendar.months.map((month, i) => i ? month : { ...month, length: 30 }) }
    await expect(repo.updateCalendar(worldId, changed)).rejects.toThrow('estações ou uma data')
  })

  it('validates and saves landmarks, detects conflicts and protects structural changes', async () => {
    const world = await repo.getWorld(worldId)
    const content = { categories: [{ id: 'festival', name: 'Festival', color: '#aabbcc' }], landmarks: [{ id: 'marco', title: 'Marco', description: '', categoryId: 'festival', kind: 'once' as const, start: { year: 0, month: 1, day: 1 } }] }
    const expected = JSON.stringify(world.calendarLandmarks)
    const calendar = JSON.stringify(world.calendar)
    await repo.updateCalendarLandmarks(worldId, content, expected, calendar)
    expect((await repo.getWorld(worldId)).calendarLandmarks).toEqual(content)
    await expect(repo.updateCalendarLandmarks(worldId, content, expected, calendar)).rejects.toThrow('mudaram')
    const changed = { ...world.calendar, months: world.calendar.months.map((month, i) => i ? month : { ...month, length: 30 }) }
    await expect(repo.updateCalendar(worldId, changed)).rejects.toThrow('marcos configurados')
  })

  it('blocks structural calendar changes while active or trashed records have dates', async () => {
    const event = await repo.createEntity(worldId, {
      type: 'event', title: 'Marco sintético', properties: { eventDate: { start: { year: 0, month: 1, day: 1 } } },
    })
    const current = (await repo.getWorld(worldId)).calendar
    const changed = { ...current, months: current.months.map((month, index) => index === 0 ? { ...month, length: month.length + 1 } : month) }

    await expect(repo.updateCalendar(worldId, changed)).rejects.toThrow('1 campo(s) de data')
    expect((await repo.getWorld(worldId)).calendar.months[0].length).toBe(current.months[0].length)
    await repo.deleteEntity(worldId, event.id)
    await expect(repo.updateCalendar(worldId, changed)).rejects.toThrow('1 campo(s) de data')

    await expect(repo.updateCalendar(worldId, { ...current, eras: { ...current.eras, after: 'Era Nova' } })).resolves.toMatchObject({
      calendar: { eras: { after: 'Era Nova' } },
    })
  })

  it('persists character themes across creation and unrelated edits', async () => {
    const entity = await repo.createEntity(worldId, {
      type: 'character', title: 'Val', theme: 'green', properties: { age: 25 },
    })
    expect((await repo.getEntity(worldId, entity.id))?.theme).toBe('green')
    await repo.updateEntity(worldId, entity.id, { theme: 'violet' })
    await repo.updateEntity(worldId, entity.id, { title: 'Valentina' })
    expect(await repo.getEntity(worldId, entity.id)).toMatchObject({
      title: 'Valentina', theme: 'violet', properties: { age: 25 },
    })
  })

  it('returns null for a missing entity instead of throwing', async () => {
    expect(await repo.getEntity(worldId, crypto.randomUUID())).toBeNull()
  })

  it('updates an entity, recomputing the slug when the title changes', async () => {
    const entity = await repo.createEntity(worldId, { type: 'character', title: 'Old Name' })

    const updated = await repo.updateEntity(worldId, entity.id, { title: 'New Name' })

    expect(updated.title).toBe('New Name')
    expect(updated.slug).toBe('new-name')
    expect(updated.id).toBe(entity.id)
    expect(updated.updatedAt).not.toBe(entity.updatedAt)
  })

  it('removes an existing cover image explicitly', async () => {
    const coverAssetId = crypto.randomUUID()
    const entity = await repo.createEntity(worldId, {
      type: 'tale',
      title: 'Sem capa',
      coverAssetId,
    })

    const updated = await repo.updateEntity(worldId, entity.id, { coverAssetId: null })

    expect(updated.coverAssetId).toBeUndefined()
    expect((await repo.getEntity(worldId, entity.id))?.coverAssetId).toBeUndefined()
  })

  it('rejects a concurrent update when expectedUpdatedAt is stale', async () => {
    const entity = await repo.createEntity(worldId, { type: 'character', title: 'Amadeus' })

    await expect(
      repo.updateEntity(worldId, entity.id, {
        title: 'Someone else won the race',
        expectedUpdatedAt: '1999-01-01T00:00:00.000Z',
      }),
    ).rejects.toThrow(ConcurrentModificationError)
  })

  it('throws EntityNotFoundError when updating a missing entity', async () => {
    await expect(repo.updateEntity(worldId, crypto.randomUUID(), { title: 'x' })).rejects.toThrow(EntityNotFoundError)
  })

  it('soft-deletes an entity into trash/ instead of erasing it', async () => {
    const entity = await repo.createEntity(worldId, { type: 'character', title: 'Doomed' })

    await repo.deleteEntity(worldId, entity.id)

    expect(await repo.getEntity(worldId, entity.id)).toBeNull()
    expect(await repo.listTrashedEntities(worldId)).toEqual(expect.arrayContaining([expect.objectContaining({ id: entity.id, type: 'character', title: 'Doomed' })]))
    const worldDir = (await readdir(path.join(workspaceDir, 'worlds')))[0]
    const trashEntries = await readdir(getTrashDir(worldDir))
    expect(trashEntries.some((name) => name.includes(entity.id))).toBe(true)
  })

  it('round-trips content and defaults to an empty document', async () => {
    const entity = await repo.createEntity(worldId, { type: 'character', title: 'Amadeus' })

    const defaultDoc = await repo.getContent(worldId, entity.id)
    expect(defaultDoc.format).toBe('tiptap-json')

    const customDoc = {
      format: 'tiptap-json' as const,
      schemaVersion: 2,
      pages: [
        { id: 'lore', title: 'Lore', body: { type: 'doc', content: [] } },
        { id: 'tecnica', title: 'Técnica', body: { type: 'doc', content: [{ type: 'paragraph' }] } },
      ],
    }
    await repo.saveContent(worldId, entity.id, customDoc)

    expect(await repo.getContent(worldId, entity.id)).toEqual(customDoc)
  })

  it('manages relations and computes backlinks by scanning targetId', async () => {
    const amadeus = await repo.createEntity(worldId, { type: 'character', title: 'Amadeus Klein' })
    const leo = await repo.createEntity(worldId, { type: 'character', title: 'Leo' })

    const relation = await repo.addRelation(worldId, amadeus.id, {
      sourceId: amadeus.id,
      targetId: leo.id,
      type: 'knows',
      directional: false,
    })

    const withRelation = await repo.getEntity(worldId, amadeus.id)
    expect(withRelation?.relations).toEqual([relation])

    const backlinks = await repo.getBacklinks(worldId, leo.id)
    expect(backlinks).toHaveLength(1)
    expect(backlinks[0].entity.id).toBe(amadeus.id)
    expect(backlinks[0].relation.id).toBe(relation.id)

    await repo.removeRelation(worldId, amadeus.id, relation.id)
    expect((await repo.getEntity(worldId, amadeus.id))?.relations).toEqual([])
    expect(await repo.getBacklinks(worldId, leo.id)).toEqual([])
  })

  it('keeps relations and backlinks intact after the target entity is renamed', async () => {
    const amadeus = await repo.createEntity(worldId, { type: 'character', title: 'Amadeus Klein' })
    const leo = await repo.createEntity(worldId, { type: 'character', title: 'Leo' })
    await repo.addRelation(worldId, amadeus.id, {
      sourceId: amadeus.id,
      targetId: leo.id,
      type: 'knows',
      directional: false,
    })

    await repo.updateEntity(worldId, leo.id, { title: 'Leonardo' })

    const backlinks = await repo.getBacklinks(worldId, leo.id)
    expect(backlinks).toHaveLength(1)
    expect(backlinks[0].entity.id).toBe(amadeus.id)
  })

  it('lists entities filtered by type and tag', async () => {
    await repo.createEntity(worldId, { type: 'character', title: 'A', tags: ['ally'] })
    await repo.createEntity(worldId, { type: 'character', title: 'B', tags: ['rival'] })
    await repo.createEntity(worldId, { type: 'location', title: 'C' })

    expect(await repo.listEntities(worldId, { type: 'location' })).toHaveLength(1)
    expect(await repo.listEntities(worldId, { tag: 'ally' })).toHaveLength(1)
    expect(await repo.listEntities(worldId)).toHaveLength(3)
  })
})
