import { describe, expect, it } from 'vitest'
import { DEFAULT_SCENE_SORT, parseSceneSortOrder, sortScenes } from './sceneOrder'

const sampleScenes = [
  { id: 's-10', title: 'Cena 10 — Porto', updatedAt: '2026-12-01T10:00:00.000Z' },
  { id: 's-2', title: 'Cena 2 — Pousada', updatedAt: '2026-12-04T10:00:00.000Z' },
  { id: 's-1-1', title: 'Cena 1.1 — Multidão', updatedAt: '2026-12-03T10:00:00.000Z' },
  { id: 's-1', title: 'Cena 1 — Praia', updatedAt: '2026-12-05T10:00:00.000Z' },
  { id: 's-1-10', title: 'Cena 1.10 — Cais', updatedAt: '2026-12-02T10:00:00.000Z' },
  { id: 's-a', title: 'Ático Antigo', updatedAt: '2026-12-06T10:00:00.000Z' },
]

describe('sceneOrder', () => {
  it('sorts naturally in alphabetical A–Z order by default without mutating input', () => {
    const before = sampleScenes.map((s) => s.id)
    const sorted = sortScenes(sampleScenes)
    expect(sorted.map((s) => s.title)).toEqual([
      'Ático Antigo',
      'Cena 1 — Praia',
      'Cena 1.1 — Multidão',
      'Cena 1.10 — Cais',
      'Cena 2 — Pousada',
      'Cena 10 — Porto',
    ])
    expect(sampleScenes.map((s) => s.id)).toEqual(before)
  })

  it('supports Z–A, most recent, and oldest sorting with deterministic tie-breakers', () => {
    expect(sortScenes(sampleScenes, 'alpha-desc').map((s) => s.title)).toEqual([
      'Cena 10 — Porto',
      'Cena 2 — Pousada',
      'Cena 1.10 — Cais',
      'Cena 1.1 — Multidão',
      'Cena 1 — Praia',
      'Ático Antigo',
    ])

    expect(sortScenes(sampleScenes, 'updated-desc').map((s) => s.id)).toEqual([
      's-a', 's-1', 's-2', 's-1-1', 's-1-10', 's-10',
    ])

    expect(sortScenes(sampleScenes, 'updated-asc').map((s) => s.id)).toEqual([
      's-10', 's-1-10', 's-1-1', 's-2', 's-1', 's-a',
    ])

    const tied = [
      { id: 'b', title: 'Mesma Cena', updatedAt: '2026-12-01T10:00:00.000Z' },
      { id: 'a', title: 'Mesma Cena', updatedAt: '2026-12-01T10:00:00.000Z' },
    ]
    expect(sortScenes(tied, 'alpha-asc').map((s) => s.id)).toEqual(['a', 'b'])
  })

  it('validates stored sort preferences and falls back to DEFAULT_SCENE_SORT', () => {
    expect(parseSceneSortOrder('alpha-desc')).toBe('alpha-desc')
    expect(parseSceneSortOrder('updated-desc')).toBe('updated-desc')
    expect(parseSceneSortOrder('invalid')).toBe(DEFAULT_SCENE_SORT)
    expect(parseSceneSortOrder(null)).toBe(DEFAULT_SCENE_SORT)
  })
})
