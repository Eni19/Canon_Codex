'use client'

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { MapPin, X } from 'lucide-react'
import { toast } from 'sonner'
import { updateSceneAction } from '@/app/actions/scenes'
import { Button } from '@/components/ui/button'
import { CardPickerField } from '@/components/ui/card-picker'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { SceneSummary } from '@/domain/scenes/scene'
import type { SceneLocationOption } from './scene-types'

interface SceneEditDialogProps {
  scene: SceneSummary
  locations: SceneLocationOption[]
  onClose: () => void
  onBeforeSubmit?: () => Promise<boolean>
}

export function SceneEditDialog({ scene, locations, onClose, onBeforeSubmit }: SceneEditDialogProps) {
  const router = useRouter()
  const formId = useId()
  const titleInputRef = useRef<HTMLInputElement>(null)
  const [title, setTitle] = useState(scene.title)
  const [locationId, setLocationId] = useState(scene.background.locationId)
  const [assetId, setAssetId] = useState(scene.background.assetId)
  const [description, setDescription] = useState(scene.description ?? '')
  const [tagsText, setTagsText] = useState(scene.tags.join(', '))
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => titleInputRef.current?.focus(), 40)
    return () => window.clearTimeout(timer)
  }, [])

  const locationItems = useMemo(
    () => locations.map((l) => ({
      id: l.id,
      title: l.title,
      subtitle: l.subtitle,
      imageAssetId: l.coverAssetId ?? l.assets[0]?.id,
    })),
    [locations],
  )

  const assets = useMemo(() => {
    const currentAssets = locations.find((l) => l.id === locationId)?.assets ?? []
    if (
      locationId === scene.background.locationId
      && scene.background.assetId
      && !currentAssets.some((asset) => asset.id === scene.background.assetId)
    ) {
      return [{ id: scene.background.assetId, label: 'Imagem atual da cena' }, ...currentAssets]
    }
    return currentAssets
  }, [locations, locationId, scene.background.locationId, scene.background.assetId])

  const handleLocationChange = (nextLocationId: string) => {
    const nextLocation = locations.find((l) => l.id === nextLocationId)
    setLocationId(nextLocationId)
    setAssetId(nextLocation?.coverAssetId ?? nextLocation?.assets[0]?.id ?? '')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending) return
    setError(null)
    setPending(true)
    try {
      if (onBeforeSubmit) {
        const ready = await onBeforeSubmit()
        if (!ready) {
          setError('Não foi possível salvar as alterações pendentes do canvas antes de editar a cena.')
          return
        }
      }
      const formData = new FormData()
      formData.set('title', title)
      formData.set('locationId', locationId)
      formData.set('assetId', assetId)
      formData.set('description', description)
      formData.set('tags', tagsText)

      const result = await updateSceneAction(scene.id, formData)
      if (!result.ok) {
        setError(result.error)
        return
      }
      toast.success('Cena atualizada')
      onClose()
      router.refresh()
    } catch {
      setError('Não foi possível atualizar a cena.')
    } finally {
      setPending(false)
    }
  }

  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      className="fixed inset-0 z-[1500] grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
      onMouseDown={() => { if (!pending) onClose() }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !pending) {
          event.stopPropagation()
          onClose()
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Editar cena"
        onMouseDown={(event) => event.stopPropagation()}
        className="w-full max-w-md border border-border bg-popover p-6 text-popover-foreground shadow-2xl"
      >
        <header className="mb-5 flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <p className="text-[.62rem] font-semibold tracking-[.2em] text-primary uppercase">Cena</p>
            <h2 className="mt-1 font-serif text-2xl font-semibold">Editar cena</h2>
          </div>
          <button
            type="button"
            disabled={pending}
            onClick={onClose}
            aria-label="Fechar"
            className="grid size-8 place-items-center text-muted-foreground hover:text-primary disabled:opacity-50"
          >
            <X className="size-4" />
          </button>
        </header>

        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor={`${formId}-title`}>Nome da cena</Label>
            <Input
              ref={titleInputRef}
              id={`${formId}-title`}
              name="title"
              required
              disabled={pending}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Orfanato — Entrada"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`${formId}-location`}>Local</Label>
            <CardPickerField
              id={`${formId}-location`}
              name="locationId"
              disabled={pending}
              value={locationId}
              onChange={handleLocationChange}
              items={locationItems}
              title="Escolher local"
              placeholder="Escolha um local"
              searchPlaceholder="Buscar local por nome"
              emptyMessage="Nenhum local encontrado."
              fallbackIcon={<MapPin />}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`${formId}-asset`}>Imagem ou mapa</Label>
            <select
              key={locationId}
              id={`${formId}-asset`}
              name="assetId"
              required
              disabled={pending}
              value={assetId}
              onChange={(event) => setAssetId(event.target.value)}
              className="h-9 w-full rounded-md border border-border bg-popover px-3 text-sm text-popover-foreground [color-scheme:dark]"
            >
              <option className="bg-popover text-popover-foreground" value="">Escolha uma imagem</option>
              {assets.map((asset) => (
                <option className="bg-popover text-popover-foreground" key={asset.id} value={asset.id}>
                  {asset.label}
                </option>
              ))}
            </select>
            {locationId && assets.length === 0 && (
              <p className="text-xs text-warning">Este local ainda não possui imagens.</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`${formId}-description`}>Descrição</Label>
            <Textarea
              id={`${formId}-description`}
              name="description"
              rows={2}
              disabled={pending}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`${formId}-tags`}>Etiquetas</Label>
            <Input
              id={`${formId}-tags`}
              name="tags"
              disabled={pending}
              value={tagsText}
              onChange={(event) => setTagsText(event.target.value)}
              placeholder="combate, sessão 4"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pending || !title.trim() || !locationId || !assetId || assets.length === 0}>
              {pending ? 'Salvando...' : 'Salvar alterações'}
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
