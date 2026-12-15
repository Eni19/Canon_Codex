import { z } from 'zod'

export const SceneSortOrderSchema = z.enum(['alpha-asc', 'alpha-desc', 'updated-desc', 'updated-asc'])
export type SceneSortOrder = z.infer<typeof SceneSortOrderSchema>

export const DEFAULT_SCENE_SORT: SceneSortOrder = 'alpha-asc'
export const SCENE_SORT_STORAGE_KEY = 'canon-codex-scenes-sort'

export const SCENE_SORT_OPTIONS: ReadonlyArray<{ value: SceneSortOrder; label: string }> = [
  { value: 'alpha-asc', label: 'A–Z' },
  { value: 'alpha-desc', label: 'Z–A' },
  { value: 'updated-desc', label: 'Recentes' },
  { value: 'updated-asc', label: 'Antigas' },
]

const titleCollator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true })

/** Validates a stored scene sort preference, falling back to alphabetical A–Z. */
export function parseSceneSortOrder(value: unknown): SceneSortOrder {
  const parsed = SceneSortOrderSchema.safeParse(value)
  return parsed.success ? parsed.data : DEFAULT_SCENE_SORT
}

function compareByTitle(left: { id: string; title: string; updatedAt: string }, right: { id: string; title: string; updatedAt: string }): number {
  const byTitle = titleCollator.compare(left.title, right.title)
  if (byTitle !== 0) return byTitle
  const byUpdated = right.updatedAt.localeCompare(left.updatedAt)
  if (byUpdated !== 0) return byUpdated
  return left.id.localeCompare(right.id)
}

/** Returns a sorted copy of scenes without mutating the input array. */
export function sortScenes<T extends { id: string; title: string; updatedAt: string }>(
  scenes: readonly T[],
  order: SceneSortOrder = DEFAULT_SCENE_SORT,
): T[] {
  return [...scenes].sort((left, right) => {
    switch (order) {
      case 'alpha-asc':
        return compareByTitle(left, right)
      case 'alpha-desc': {
        const byTitle = titleCollator.compare(right.title, left.title)
        if (byTitle !== 0) return byTitle
        const byUpdated = right.updatedAt.localeCompare(left.updatedAt)
        if (byUpdated !== 0) return byUpdated
        return left.id.localeCompare(right.id)
      }
      case 'updated-desc': {
        const byUpdated = right.updatedAt.localeCompare(left.updatedAt)
        return byUpdated !== 0 ? byUpdated : compareByTitle(left, right)
      }
      case 'updated-asc': {
        const byUpdated = left.updatedAt.localeCompare(right.updatedAt)
        return byUpdated !== 0 ? byUpdated : compareByTitle(left, right)
      }
    }
  })
}
