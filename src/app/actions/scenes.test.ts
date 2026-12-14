import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultWorldSeed } from '@/domain/worlds/defaultWorldSeed'

const mocks = vi.hoisted(() => ({
  getScene: vi.fn(),
  updateScene: vi.fn(),
  getAsset: vi.fn(),
  revalidatePath: vi.fn(),
}))

vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath }))
vi.mock('next/navigation', () => ({
  redirect: () => { throw new Error('REDIRECT') },
}))
vi.mock('@/services/worlds/getCurrentWorld', () => ({ getCurrentWorld: async () => fixedWorld }))
vi.mock('@/repositories', () => ({
  getSceneRepository: () => mocks,
  getAssetStore: () => mocks,
}))

import { updateSceneAction } from './scenes'

const fixedWorld = createDefaultWorldSeed()
const sceneId = '00000000-0000-4000-8000-000000000010'
const oldLocationId = '00000000-0000-4000-8000-000000000020'
const oldAssetId = '00000000-0000-4000-8000-000000000030'
const newLocationId = '00000000-0000-4000-8000-000000000040'
const newAssetId = '00000000-0000-4000-8000-000000000050'

const currentScene = {
  schemaVersion: 1,
  id: sceneId,
  worldId: fixedWorld.id,
  title: 'Cena Inicial',
  description: 'Descrição inicial',
  tags: ['inicial'],
  background: { locationId: oldLocationId, assetId: oldAssetId, width: 1280, height: 720 },
  grid: { enabled: false, type: 'square' as const, cellSize: 70, offsetX: 0, offsetY: 0, opacity: 0.25, snapTokens: false },
  canvasSnapshot: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
}

describe('updateSceneAction', () => {
  beforeEach(() => {
    mocks.getScene.mockReset().mockResolvedValue(currentScene)
    mocks.updateScene.mockReset().mockResolvedValue(currentScene)
    mocks.getAsset.mockReset().mockResolvedValue(null)
    mocks.revalidatePath.mockReset()
  })

  it('atualiza a cena com nova imagem e revalida as rotas afetadas', async () => {
    mocks.getAsset.mockResolvedValue({ id: newAssetId, width: 1920, height: 1080 })
    const form = new FormData()
    form.set('title', '  Orfanato — Pátio  ')
    form.set('description', '  Chuva forte  ')
    form.set('tags', 'combate, sessão 4, ')
    form.set('locationId', newLocationId)
    form.set('assetId', newAssetId)

    const result = await updateSceneAction(sceneId, form)

    expect(result).toEqual({ ok: true })
    expect(mocks.updateScene).toHaveBeenCalledWith(fixedWorld.id, sceneId, {
      title: 'Orfanato — Pátio',
      description: 'Chuva forte',
      tags: ['combate', 'sessão 4'],
      locationId: newLocationId,
      assetId: newAssetId,
      width: 1920,
      height: 1080,
    })
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/scenes')
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/scenes/${sceneId}`)
  })

  it('mantém as dimensões atuais quando a imagem da cena é preservada sem metadados no store', async () => {
    const form = new FormData()
    form.set('title', 'Cena Renomeada')
    form.set('description', '')
    form.set('tags', '')
    form.set('locationId', oldLocationId)
    form.set('assetId', oldAssetId)

    const result = await updateSceneAction(sceneId, form)

    expect(result).toEqual({ ok: true })
    expect(mocks.updateScene).toHaveBeenCalledWith(fixedWorld.id, sceneId, {
      title: 'Cena Renomeada',
      description: '',
      tags: [],
      locationId: oldLocationId,
      assetId: oldAssetId,
      width: 1280,
      height: 720,
    })
  })

  it('retorna erro quando a cena não existe', async () => {
    mocks.getScene.mockResolvedValue(null)
    const form = new FormData()
    form.set('title', 'Qualquer')
    form.set('locationId', oldLocationId)
    form.set('assetId', oldAssetId)

    const result = await updateSceneAction(sceneId, form)

    expect(result).toEqual({ ok: false, error: 'Cena não encontrada.' })
    expect(mocks.updateScene).not.toHaveBeenCalled()
  })

  it('retorna erro quando o título está vazio', async () => {
    const form = new FormData()
    form.set('title', '   ')
    form.set('locationId', oldLocationId)
    form.set('assetId', oldAssetId)

    const result = await updateSceneAction(sceneId, form)

    expect(result).toEqual({ ok: false, error: 'Informe um nome para a cena.' })
    expect(mocks.updateScene).not.toHaveBeenCalled()
  })

  it('retorna erro quando a nova imagem escolhida não possui dimensões válidas', async () => {
    mocks.getAsset.mockResolvedValue({ id: newAssetId })
    const form = new FormData()
    form.set('title', 'Cena válida')
    form.set('locationId', newLocationId)
    form.set('assetId', newAssetId)

    const result = await updateSceneAction(sceneId, form)

    expect(result).toEqual({ ok: false, error: 'A imagem escolhida não possui dimensões válidas.' })
    expect(mocks.updateScene).not.toHaveBeenCalled()
  })
})
