'use client'

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { MapPin, X } from 'lucide-react'
import { toast } from 'sonner'
import { updateSceneAction } from '@/app/actions/scenes'
import { ImageField } from '@/components/entities/entity-editor/image-field'
import { Button } from '@/components/ui/button'
import { CardPickerField } from '@/components/ui/card-picker'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { SceneSummary } from '@/domain/scenes/scene'
import { cn } from '@/lib/utils'
import type { SceneLocationOption } from './scene-types'

interface SceneEditDialogProps {
  scene: SceneSummary
  locations: SceneLocationOption[]
  onClose: () => void
  onBeforeSubmit?: () => Promise<boolean>
}

type ImageSourceMode = 'location' | 'custom'

export function SceneEditDialog({ scene, locations, onClose, onBeforeSubmit }: SceneEditDialogProps) {
  const router = useRouter()
  const formId = useId()
  const titleInputRef = useRef<HTMLInputElement>(null)
  const initialLocationId = scene.background.locationId ?? ''
  const initialLocation = locations.find((l) => l.id === initialLocationId)
  const initiallyUsesLocationAsset = Boolean(
    initialLocation && initialLocation.assets.some((asset) => asset.id === scene.background.assetId),
  )

  const [title, setTitle] = useState(scene.title)
  const [locationId, setLocationId] = useState(initialLocationId)
  const [imageSource, setImageSource] = useState<ImageSourceMode>(
    initiallyUsesLocationAsset ? 'location' : 'custom',
  )
  const [locationAssetId, setLocationAssetId] = useState(
    initiallyUsesLocationAsset
      ? scene.background.assetId
      : initialLocation?.coverAssetId ?? initialLocation?.assets[0]?.id ?? '',
  )
  const [customAssetId, setCustomAssetId] = useState(
    initiallyUsesLocationAsset ? '' : scene.background.assetId,
  )
  const [uploading, setUploading] = useState(false)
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

  const assets = useMemo(() => locations.find((l) => l.id === locationId)?.assets ?? [], [locations, locationId])
  const hasLocationImages = Boolean(locationId) && assets.length > 0
  const effectiveMode: ImageSourceMode = hasLocationImages ? imageSource : 'custom'
  const effectiveAssetId = effectiveMode === 'location' ? locationAssetId : customAssetId

  const handleLocationChange = (nextLocationId: string) => {
    const nextLocation = locations.find((l) => l.id === nextLocationId)
    setLocationId(nextLocationId)
    if (nextLocation && nextLocation.assets.length > 0) {
      setLocationAssetId(nextLocation.coverAssetId ?? nextLocation.assets[0]?.id ?? '')
      if (!customAssetId) setImageSource('location')
    } else {
      setLocationAssetId('')
      setImageSource('custom')
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending || uploading) return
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
      formData.set('assetId', effectiveAssetId)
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
      onMouseDown={() => { if (!pending && !uploading) onClose() }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !pending && !uploading) {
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
        className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto border border-border bg-popover p-6 text-popover-foreground shadow-2xl"
      >
        <header className="mb-5 flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <p className="text-[.62rem] font-semibold tracking-[.2em] text-primary uppercase">Cena</p>
            <h2 className="mt-1 font-serif text-2xl font-semibold">Editar cena</h2>
          </div>
          <button
            type="button"
            disabled={pending || uploading}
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
            <Label htmlFor={`${formId}-location`}>Local <span className="font-normal text-muted-foreground">(opcional)</span></Label>
            <CardPickerField
              id={`${formId}-location`}
              name="locationId"
              clearable
              disabled={pending}
              value={locationId}
              onChange={handleLocationChange}
              items={locationItems}
              title="Escolher local"
              placeholder="Nenhum local (opcional)"
              searchPlaceholder="Buscar local por nome"
              emptyMessage="Nenhum local encontrado."
              fallbackIcon={<MapPin />}
            />
          </div>

          {hasLocationImages && (
            <div className="space-y-1.5">
              <Label>Origem da imagem</Label>
              <div className="grid grid-cols-2 gap-1 rounded-md border border-border bg-muted/40 p-1">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => setImageSource('location')}
                  className={cn(
                    'rounded px-2.5 py-1.5 text-xs font-medium transition-colors',
                    effectiveMode === 'location' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Imagem do local
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => setImageSource('custom')}
                  className={cn(
                    'rounded px-2.5 py-1.5 text-xs font-medium transition-colors',
                    effectiveMode === 'custom' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Imagem própria
                </button>
              </div>
            </div>
          )}

          {effectiveMode === 'location' ? (
            <div className="space-y-1.5">
              <Label htmlFor={`${formId}-asset`}>Imagem ou mapa do local</Label>
              <select
                key={locationId}
                id={`${formId}-asset`}
                name="assetId"
                required
                disabled={pending}
                value={locationAssetId}
                onChange={(event) => setLocationAssetId(event.target.value)}
                className="h-9 w-full rounded-md border border-border bg-popover px-3 text-sm text-popover-foreground [color-scheme:dark]"
              >
                <option className="bg-popover text-popover-foreground" value="">Escolha uma imagem</option>
                {assets.map((asset) => (
                  <option className="bg-popover text-popover-foreground" key={asset.id} value={asset.id}>
                    {asset.label}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <ImageField
              name="assetId"
              label="Imagem da cena"
              aspect="aspect-video"
              initialAssetId={customAssetId || undefined}
              onChange={(id) => setCustomAssetId(id ?? '')}
              onUploadingChange={setUploading}
              hint={locationId ? 'Com imagem própria, os pontos de interesse do local não aparecem nesta cena.' : 'PNG, JPEG, WebP ou GIF.'}
            />
          )}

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
            <Button type="button" variant="outline" disabled={pending || uploading} onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pending || uploading || !title.trim() || !effectiveAssetId}>
              {pending ? 'Salvando...' : uploading ? 'Enviando imagem...' : 'Salvar alterações'}
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
