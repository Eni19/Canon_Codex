import { NextResponse } from 'next/server'
import { semanticEncoderRequest, semanticIndexPublication } from '@/domain/search/semanticSearch'
import {
  claimSemanticIndexJobs,
  publishSemanticIndexJobs,
  SemanticSearchError,
} from '@/services/search/semanticSearch'
import { getCurrentWorld } from '@/services/worlds/getCurrentWorld'

export const runtime = 'nodejs'

const responseHeaders = { 'Cache-Control': 'no-store' }
const maxPublicationBytes = 64 * 1024 * 1024

function isJson(request: Request): boolean {
  return request.headers.get('content-type')?.split(';')[0].trim() === 'application/json'
}

function errorResponse(error: unknown) {
  if (!(error instanceof SemanticSearchError)) throw error
  return NextResponse.json({ error: error.message }, { status: error.status, headers: responseHeaders })
}

async function readPublication(request: Request): Promise<unknown> {
  const reader = request.body?.getReader()
  if (!reader) return null
  const decoder = new TextDecoder()
  const parts: string[] = []
  let size = 0
  try {
    for (;;) {
      const part = await reader.read()
      if (part.done) break
      size += part.value.byteLength
      if (size > maxPublicationBytes) {
        void reader.cancel().catch(() => {})
        throw new SemanticSearchError('O lote excede o limite da publicação semântica.', 413)
      }
      parts.push(decoder.decode(part.value, { stream: true }))
    }
    parts.push(decoder.decode())
    return JSON.parse(parts.join(''))
  } catch (error) {
    if (error instanceof SemanticSearchError) throw error
    return null
  } finally {
    reader.releaseLock()
  }
}

export async function POST(request: Request) {
  if (!isJson(request)) return NextResponse.json({ error: 'Informe o mundo em JSON.' }, { status: 415 })
  const parsed = semanticEncoderRequest.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Informe um mundo válido.' }, { status: 400 })
  const world = await getCurrentWorld()
  if (world.id !== parsed.data.worldId) return NextResponse.json({ error: 'O mundo ativo mudou. Reabra a pesquisa.' }, { status: 409 })
  try {
    return NextResponse.json(claimSemanticIndexJobs(world, parsed.data.modelVersion), { headers: responseHeaders })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function PUT(request: Request) {
  if (!isJson(request)) return NextResponse.json({ error: 'Envie os vetores em JSON.' }, { status: 415 })
  const world = await getCurrentWorld()
  try {
    const parsed = semanticIndexPublication.safeParse(await readPublication(request))
    if (!parsed.success) return NextResponse.json({ error: 'Informe um lote e vetores válidos.' }, { status: 400 })
    if (world.id !== parsed.data.worldId) return NextResponse.json({ error: 'O mundo ativo mudou. Reabra a pesquisa.' }, { status: 409 })
    return NextResponse.json(publishSemanticIndexJobs(world, parsed.data), { headers: responseHeaders })
  } catch (error) {
    return errorResponse(error)
  }
}
