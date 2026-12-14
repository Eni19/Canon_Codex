import type { SceneLocationOption } from '@/components/scenes/scene-types'
import type { Entity } from '@/domain/entities/entity'
import { getAssetStore } from '@/repositories'

/** Monta as opções de locais e suas imagens disponíveis para criar ou editar uma cena. */
export async function buildSceneLocationOptions(worldId: string, locations: Entity[]): Promise<SceneLocationOption[]> {
  const store = getAssetStore()
  return Promise.all(locations.map(async (location) => {
    const ids = [...new Set([location.coverAssetId, ...(location.galleryAssetIds ?? [])].filter((id): id is string => Boolean(id)))]
    const assets = await Promise.all(ids.map(async (id, index) => ({
      id,
      label: (await store.getAsset(worldId, id))?.originalFilename ?? `Imagem ${index + 1}`,
    })))
    return {
      id: location.id,
      title: location.title,
      coverAssetId: location.coverAssetId ?? assets[0]?.id,
      assets,
    }
  }))
}
