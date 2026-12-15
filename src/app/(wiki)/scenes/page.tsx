import { connection } from 'next/server'
import { SceneCreateForm } from '@/components/scenes/scene-create-form'
import { SceneList } from '@/components/scenes/scene-list'
import { DEFAULT_SCENE_SORT, sortScenes } from '@/domain/scenes/sceneOrder'
import { getSceneRepository, getWorldRepository } from '@/repositories'
import { buildSceneLocationOptions } from '@/services/scenes/listSceneLocationOptions'
import { getCurrentWorld } from '@/services/worlds/getCurrentWorld'

export default async function ScenesPage() {
  await connection()
  const world = await getCurrentWorld()
  const repo = getWorldRepository()
  const [scenes, locations] = await Promise.all([
    getSceneRepository().listScenes(world.id),
    repo.listEntities(world.id, { type: 'location' }),
  ])
  const locationOptions = await buildSceneLocationOptions(world.id, locations)
  const locationTitles = Object.fromEntries(locations.map((location) => [location.id, location.title]))
  const sortedScenes = sortScenes(scenes, DEFAULT_SCENE_SORT)

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 md:px-10">
      <header className="mb-8 border-b pb-5">
        <p className="text-xs font-semibold tracking-[.22em] text-primary uppercase">Theater of Mind</p>
        <h1 className="mt-2 font-serif text-4xl font-semibold">Cenas</h1>
        <p className="mt-2 text-sm text-muted-foreground">Coloque seu mundo em cena para narrar, movimentar e revelar.</p>
      </header>
      <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
        <section>
          <SceneList scenes={sortedScenes} locations={locationOptions} locationTitles={locationTitles} />
        </section>
        <aside className="h-fit border bg-card/40 p-5">
          <h2 className="mb-5 font-serif text-xl">Preparar nova cena</h2>
          <SceneCreateForm locations={locationOptions} />
        </aside>
      </div>
    </div>
  )
}
