import { describe, expect, it, vi } from 'vitest'
import { createDefaultWorldSeed } from '@/domain/worlds/defaultWorldSeed'

const currentWorld = createDefaultWorldSeed()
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
  it('valida origem, consulta, limite e formato do corpo', async () => {
    const valid = { worldId: currentWorld.id, query: 'a ponte' }
    expect((await POST(request({ ...valid, source: 'board' }))).status).toBe(400)
    expect((await POST(request({ ...valid, limit: 200 }))).status).toBe(400)
    expect((await POST(request({ ...valid, query: '   ' }))).status).toBe(400)
    expect((await POST(request(valid, 'text/plain'))).status).toBe(415)
    expect(search).not.toHaveBeenCalled()
  })

  it('recusa o mundo de um formulário que já não está ativo', async () => {
    const worldId = '60e86864-6153-4ca7-a55f-1d0786021ce9'
    expect((await POST(request({ worldId, query: 'a ponte' }))).status).toBe(409)
    expect(search).not.toHaveBeenCalled()
  })

  it('passa a origem e o tipo ao serviço com limite padrão', async () => {
    search.mockResolvedValue({ results: [], status: { indexed: 0 } })
    const body = { worldId: currentWorld.id, query: 'a ponte', source: 'sheet', type: 'character' }
    expect((await POST(request(body))).status).toBe(200)
    expect(search).toHaveBeenCalledWith(currentWorld, { ...body, limit: 10 })
  })
})
