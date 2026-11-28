import { NextResponse } from 'next/server'
import { semanticSearchRequest } from '@/domain/search/semanticSearch'
import { searchWorldSemantically, SemanticSearchError } from '@/services/search/semanticSearch'
import { getCurrentWorld } from '@/services/worlds/getCurrentWorld'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
    return NextResponse.json({ error: 'Envie a consulta em JSON.' }, { status: 415 })
  }
  const parsed = semanticSearchRequest.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Informe uma consulta e filtros válidos.' }, { status: 400 })
  const world = await getCurrentWorld()
  if (world.id !== parsed.data.worldId) return NextResponse.json({ error: 'O mundo ativo mudou. Reabra a pesquisa.' }, { status: 409 })
  try {
    return NextResponse.json(await searchWorldSemantically(world, parsed.data), {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    if (!(error instanceof SemanticSearchError)) throw error
    return NextResponse.json({ error: error.message }, { status: error.status })
  }
}
