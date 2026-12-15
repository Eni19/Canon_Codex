import { z } from 'zod'
import { exportWorldZip, WorldNotFoundError } from '@/services/worlds/worldPackage'

const worldIdSchema = z.uuid()

export async function GET(_request: Request, context: { params: Promise<{ worldId: string }> }) {
  const { worldId } = await context.params
  if (!worldIdSchema.safeParse(worldId).success) {
    return new Response('Identificador de mundo inválido.', { status: 400 })
  }

  try {
    const { filename, bytes } = await exportWorldZip(worldId)
    return new Response(new Uint8Array(bytes), {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (error) {
    if (error instanceof WorldNotFoundError) {
      return new Response(error.message, { status: 404 })
    }
    return new Response('Não foi possível exportar o mundo.', { status: 500 })
  }
}
