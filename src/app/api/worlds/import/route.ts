import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { WorldImportError } from '@/services/worlds/worldLibrary'
import { importWorldsFromUploadedFiles, importWorldsFromZip } from '@/services/worlds/worldPackage'

const ACTIVE_WORLD_COOKIE = 'canon-codex-world'

export async function POST(request: Request) {
  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Envie os arquivos em formato multipart/form-data.' }, { status: 400 })
  }

  const mode = String(formData.get('mode') ?? '')
  try {
    let imported
    if (mode === 'zip') {
      const file = formData.get('file')
      if (!(file instanceof File) || file.size === 0) {
        return NextResponse.json({ error: 'Selecione um arquivo .zip para importar.' }, { status: 400 })
      }
      imported = await importWorldsFromZip(new Uint8Array(await file.arrayBuffer()))
    } else if (mode === 'directory') {
      const files = formData.getAll('files')
      const paths = formData.getAll('paths')
      if (files.length === 0 || files.length !== paths.length) {
        return NextResponse.json({ error: 'Selecione uma pasta válida para importar.' }, { status: 400 })
      }
      const uploaded = await Promise.all(files.map(async (entry, index) => {
        if (!(entry instanceof File)) {
          throw new WorldImportError('A seleção da pasta contém um item inválido.')
        }
        const relativePath = typeof paths[index] === 'string' ? paths[index] : entry.name
        return {
          relativePath,
          bytes: new Uint8Array(await entry.arrayBuffer()),
        }
      }))
      imported = await importWorldsFromUploadedFiles(uploaded)
    } else {
      return NextResponse.json({ error: 'Modo de importação inválido.' }, { status: 400 })
    }

    const store = await cookies()
    store.set(ACTIVE_WORLD_COOKIE, imported[0].id, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    })
    revalidatePath('/')
    return NextResponse.json({
      worlds: imported.map((world) => ({ id: world.id, name: world.name })),
    })
  } catch (error) {
    if (error instanceof WorldImportError) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    return NextResponse.json({ error: 'Não foi possível importar o mundo selecionado.' }, { status: 500 })
  }
}
