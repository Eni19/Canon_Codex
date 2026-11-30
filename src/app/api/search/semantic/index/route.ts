import { NextResponse } from 'next/server'
import { semanticWorldRequest } from '@/domain/search/semanticSearch'
import { getSemanticIndexStatus, SemanticSearchError, startSemanticIndex } from '@/services/search/semanticSearch'
import { getCurrentWorld } from '@/services/worlds/getCurrentWorld'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const worldId = new URL(request.url).searchParams.get('worldId')
  const world = await getCurrentWorld()
  if (world.id !== worldId) return NextResponse.json({ error: 'O mundo ativo mudou. Reabra a pesquisa.' }, { status: 409 })
  return NextResponse.json({ status: getSemanticIndexStatus(world) }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
    return NextResponse.json({ error: 'Informe o mundo em JSON.' }, { status: 415 })
  }
  const parsed = semanticWorldRequest.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Informe um mundo válido.' }, { status: 400 })
  const world = await getCurrentWorld()
  if (world.id !== parsed.data.worldId) return NextResponse.json({ error: 'O mundo ativo mudou. Reabra a pesquisa.' }, { status: 409 })
  try {
    return NextResponse.json({ status: startSemanticIndex(world) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (!(error instanceof SemanticSearchError)) throw error
    return NextResponse.json({ error: error.message }, { status: error.status })
  }
}
