'use client'
import { useState, useTransition } from 'react'
import { Copy, Pencil, Trash2 } from 'lucide-react'
import { deleteSceneAction, duplicateSceneAction } from '@/app/actions/scenes'
import type { SceneSummary } from '@/domain/scenes/scene'
import { SceneEditDialog } from './scene-edit-dialog'
import type { SceneLocationOption } from './scene-types'

export function SceneListActions({ scene, locations }: { scene: SceneSummary; locations: SceneLocationOption[] }) {
  const [pending, start] = useTransition()
  const [editing, setEditing] = useState(false)
  return (
    <>
      <div className="flex gap-1">
        <button disabled={pending} title="Editar" aria-label="Editar cena" onClick={() => setEditing(true)} className="p-2 text-muted-foreground hover:text-primary"><Pencil className="size-4" /></button>
        <button disabled={pending} title="Duplicar" onClick={() => start(() => void duplicateSceneAction(scene.id))} className="p-2 text-muted-foreground hover:text-primary"><Copy className="size-4" /></button>
        <button disabled={pending} title="Excluir" onClick={() => { if (confirm(`Mover “${scene.title}” para a lixeira? A cena pode ser restaurada por 7 dias.`)) start(() => void deleteSceneAction(scene.id)) }} className="p-2 text-muted-foreground hover:text-destructive"><Trash2 className="size-4" /></button>
      </div>
      {editing && <SceneEditDialog scene={scene} locations={locations} onClose={() => setEditing(false)} />}
    </>
  )
}
