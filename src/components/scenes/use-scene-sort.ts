'use client'

import { useCallback, useSyncExternalStore } from 'react'
import {
  DEFAULT_SCENE_SORT,
  parseSceneSortOrder,
  SCENE_SORT_STORAGE_KEY,
  type SceneSortOrder,
} from '@/domain/scenes/sceneOrder'

const SORT_CHANGE_EVENT = 'canon-codex-scenes-sort-change'

function readSnapshot(): SceneSortOrder {
  try {
    return parseSceneSortOrder(window.localStorage.getItem(SCENE_SORT_STORAGE_KEY))
  } catch {
    return DEFAULT_SCENE_SORT
  }
}

function getServerSnapshot(): SceneSortOrder {
  return DEFAULT_SCENE_SORT
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === SCENE_SORT_STORAGE_KEY) onChange()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener(SORT_CHANGE_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(SORT_CHANGE_EVENT, onChange)
  }
}

/** Reads and updates the browser-persisted sort order for scenes without SSR hydration mismatch. */
export function useSceneSortOrder(): [SceneSortOrder, (next: SceneSortOrder) => void] {
  const sortOrder = useSyncExternalStore(subscribe, readSnapshot, getServerSnapshot)
  const setSortOrder = useCallback((next: SceneSortOrder) => {
    const validated = parseSceneSortOrder(next)
    try {
      window.localStorage.setItem(SCENE_SORT_STORAGE_KEY, validated)
    } catch {
      // Storage unavailable; keep session updates via event notification.
    }
    window.dispatchEvent(new Event(SORT_CHANGE_EVENT))
  }, [])
  return [sortOrder, setSortOrder]
}
