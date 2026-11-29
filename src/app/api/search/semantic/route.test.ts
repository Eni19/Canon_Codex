import { describe, expect, it, vi } from 'vitest'
import { semanticModelVersion, semanticVectorDimensions } from '@/domain/search/semanticSearch'
import { createDefaultWorldSeed } from '@/domain/worlds/defaultWorldSeed'

const currentWorld = createDefaultWorldSeed()
const vector = [1, ...Array<number>(semanticVectorDimensions - 1).fill(0)]
const valid = { worldId: currentWorld.id, modelVersion: semanticModelVersion, profile: 'a'.repeat(64), vector }
const search = vi.hoisted(() => vi.fn())
vi.mock('@/services/worlds/getCurrentWorld', () => ({ getCurrentWorld: async () => currentWorld }))
vi.mock('@/services/search/semanticSearch', () => ({
  searchWorldSemantically: search,
  SemanticSearchError: class extends Error {},
}))

import { POST } from './route'

function request(body: object, contentType = 'application/json') {
  return new Request('http://localhost/api/search/semantic', {
    method: 'POST',
    headers: { 'content-type': contentType },
    body: JSON.stringify(body),
  })
}

describe('rota de pesquisa semântica', () => {
  it('valida origem, perfil, vetor, limite e formato do corpo', async () => {
    expect((await POST(request({ ...valid, source: 'board' }))).status).toBe(400)
    expect((await POST(request({ ...valid, limit: 200 }))).status).toBe(400)
    expect((await POST(request({ ...valid, profile: 'incorreto' }))).status).toBe(400)
    expect((await POST(request({ ...valid, vector: [1] }))).status).toBe(400)
    expect((await POST(request({ ...valid, vector: vector.map(() => 0) }))).status).toBe(400)
    expect((await POST(request(valid, 'text/plain'))).status).toBe(415)
    expect(search).not.toHaveBeenCalled()
  })

  it('recusa o mundo de um formulário que já não está ativo', async () => {
    const worldId = '60e86864-6153-4ca7-a55f-1d0786021ce9'
    expect((await POST(request({ ...valid, worldId }))).status).toBe(409)
    expect(search).not.toHaveBeenCalled()
  })

  it('passa a origem e o tipo ao serviço com limite padrão', async () => {
    search.mockReturnValue({ results: [], status: { indexed: 0 } })
    const body = { ...valid, source: 'sheet', type: 'character' }
    expect((await POST(request(body))).status).toBe(200)
    expect(search).toHaveBeenCalledWith(currentWorld, { ...body, limit: 10 })
  })
})
