'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { UpdateSceneInputSchema } from '@/domain/scenes/scene'
import { getAssetStore, getSceneRepository } from '@/repositories'
import { getCurrentWorld } from '@/services/worlds/getCurrentWorld'

export type UpdateSceneActionResult = { ok: true } | { ok: false; error: string }

const tags = (v: FormDataEntryValue | null) => typeof v === 'string' ? v.split(',').map((x) => x.trim()).filter(Boolean) : []
export async function createSceneAction(formData: FormData) {
  const world = await getCurrentWorld(), assetId = String(formData.get('assetId') ?? '')
  const asset = await getAssetStore().getAsset(world.id, assetId)
  if (!asset?.width || !asset.height) throw new Error('A imagem escolhida não possui dimensões válidas')
  const locationId = String(formData.get('locationId') ?? '').trim() || undefined
  const scene = await getSceneRepository().createScene(world.id, { title: String(formData.get('title') ?? ''), description: String(formData.get('description') ?? ''), tags: tags(formData.get('tags')), locationId, assetId, width: asset.width, height: asset.height })
  revalidatePath('/scenes'); redirect(`/scenes/${scene.id}`)
}
export async function updateSceneAction(sceneId: string, formData: FormData): Promise<UpdateSceneActionResult> {
  const world = await getCurrentWorld()
  const repository = getSceneRepository()
  const current = await repository.getScene(world.id, sceneId)
  if (!current) return { ok: false, error: 'Cena não encontrada.' }

  const title = String(formData.get('title') ?? '').trim()
  if (!title) return { ok: false, error: 'Informe um nome para a cena.' }

  const description = String(formData.get('description') ?? '').trim()
  const locationId = String(formData.get('locationId') ?? '').trim() || undefined
  const assetId = String(formData.get('assetId') ?? '')
  const asset = assetId ? await getAssetStore().getAsset(world.id, assetId) : null

  let dimensions: { width: number; height: number } | null = null
  if (asset?.width && asset.height) {
    dimensions = { width: asset.width, height: asset.height }
  } else if (assetId === current.background.assetId) {
    dimensions = { width: current.background.width, height: current.background.height }
  }
  if (!dimensions) return { ok: false, error: 'A imagem escolhida não possui dimensões válidas.' }

  const parsed = UpdateSceneInputSchema.safeParse({
    title,
    description,
    tags: tags(formData.get('tags')),
    locationId,
    assetId,
    width: dimensions.width,
    height: dimensions.height,
  })
  if (!parsed.success) return { ok: false, error: 'Dados da cena inválidos.' }

  await repository.updateScene(world.id, sceneId, parsed.data)
  revalidatePath('/scenes')
  revalidatePath(`/scenes/${sceneId}`)
  return { ok: true }
}
export async function duplicateSceneAction(sceneId: string) { const world = await getCurrentWorld(); const copy = await getSceneRepository().duplicateScene(world.id, sceneId); revalidatePath('/scenes'); redirect(`/scenes/${copy.id}`) }
export async function deleteSceneAction(sceneId: string) { const world = await getCurrentWorld(); await getSceneRepository().deleteScene(world.id, sceneId); revalidatePath('/scenes') }
