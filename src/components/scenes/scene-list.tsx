'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { ArrowRight, ArrowUpDown, Clapperboard } from 'lucide-react'
import { SCENE_SORT_OPTIONS, sortScenes } from '@/domain/scenes/sceneOrder'
import type { SceneSummary } from '@/domain/scenes/scene'
import { cn } from '@/lib/utils'
import { SceneListActions } from './scene-list-actions'
import type { SceneLocationOption } from './scene-types'
import { useSceneSortOrder } from './use-scene-sort'

interface SceneListProps {
  scenes: SceneSummary[]
  locations: SceneLocationOption[]
  locationTitles: Record<string, string>
}

export function SceneList({ scenes, locations, locationTitles }: SceneListProps) {
  const [sortOrder, setSortOrder] = useSceneSortOrder()
  const sortedScenes = useMemo(() => sortScenes(scenes, sortOrder), [scenes, sortOrder])

  if (scenes.length === 0) {
    return (
      <div className="grid min-h-72 place-items-center border border-dashed text-center">
        <div>
          <Clapperboard className="mx-auto mb-3 size-10 text-primary" />
          <h2 className="font-serif text-2xl">Nenhuma cena preparada</h2>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground tabular-nums">
          {scenes.length === 1 ? '1 cena' : `${scenes.length} cenas`}
        </p>
        <div
          role="group"
          aria-label="Ordenar cenas"
          className="inline-flex flex-wrap items-center gap-1 rounded-md border border-border bg-card/40 p-1"
        >
          <span className="inline-flex items-center gap-1 px-2 text-xs text-muted-foreground">
            <ArrowUpDown className="size-3.5" aria-hidden />
            Ordenar
          </span>
          {SCENE_SORT_OPTIONS.map((option) => {
            const active = sortOrder === option.value
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => setSortOrder(option.value)}
                className={cn(
                  'rounded px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  active
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                )}
              >
                {option.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {sortedScenes.map((scene) => (
          <article key={scene.id} className="border bg-card/50 p-5">
            <div className="flex justify-between">
              <div>
                <p className="text-[.6rem] tracking-[.18em] text-primary uppercase">
                  {scene.background.locationId
                    ? (locationTitles[scene.background.locationId] ?? 'Local indisponível')
                    : 'Sem local'}
                </p>
                <h2 className="mt-1 font-serif text-xl">{scene.title}</h2>
              </div>
              <SceneListActions scene={scene} locations={locations} />
            </div>
            {scene.description && (
              <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{scene.description}</p>
            )}
            <Link
              href={`/scenes/${scene.id}`}
              className="mt-5 flex items-center justify-between border-t pt-3 text-sm hover:text-primary"
            >
              Abrir cena <ArrowRight className="size-4" />
            </Link>
          </article>
        ))}
      </div>
    </div>
  )
}
