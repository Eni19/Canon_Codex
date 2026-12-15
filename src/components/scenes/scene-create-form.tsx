'use client'
import { useMemo, useState } from 'react'
import { createSceneAction } from '@/app/actions/scenes'
import { MapPin } from 'lucide-react'
import { ImageField } from '@/components/entities/entity-editor/image-field'
import { Button } from '@/components/ui/button'
import { CardPickerField } from '@/components/ui/card-picker'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import type { SceneLocationOption } from './scene-types'

export type { SceneLocationOption }

type ImageSourceMode = 'location' | 'custom'

export function SceneCreateForm({ locations }: { locations: SceneLocationOption[] }) {
  const initialLocation = locations[0]
  const [locationId, setLocationId] = useState(initialLocation?.id ?? '')
  const [imageSource, setImageSource] = useState<ImageSourceMode>(
    initialLocation && initialLocation.assets.length > 0 ? 'location' : 'custom',
  )
  const [locationAssetId, setLocationAssetId] = useState(
    initialLocation?.coverAssetId ?? initialLocation?.assets[0]?.id ?? '',
  )
  const [customAssetId, setCustomAssetId] = useState('')
  const [uploading, setUploading] = useState(false)

  const locationItems = useMemo(
    () => locations.map((l) => ({ id: l.id, title: l.title, subtitle: l.subtitle, imageAssetId: l.coverAssetId ?? l.assets[0]?.id })),
    [locations],
  )
  const assets = useMemo(() => locations.find((l) => l.id === locationId)?.assets ?? [], [locations, locationId])
  const hasLocationImages = Boolean(locationId) && assets.length > 0
  const effectiveMode: ImageSourceMode = hasLocationImages ? imageSource : 'custom'
  const effectiveAssetId = effectiveMode === 'location' ? locationAssetId : customAssetId

  const handleLocationChange = (nextLocationId: string) => {
    setLocationId(nextLocationId)
    const nextLocation = locations.find((l) => l.id === nextLocationId)
    if (nextLocation && nextLocation.assets.length > 0) {
      setLocationAssetId(nextLocation.coverAssetId ?? nextLocation.assets[0]?.id ?? '')
      if (!customAssetId) setImageSource('location')
    } else {
      setLocationAssetId('')
      setImageSource('custom')
    }
  }

  return (
    <form action={createSceneAction} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="scene-title">Nome da cena</Label>
        <Input id="scene-title" name="title" required placeholder="Orfanato — Entrada" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="scene-location">Local <span className="font-normal text-muted-foreground">(opcional)</span></Label>
        <CardPickerField
          id="scene-location"
          name="locationId"
          clearable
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
              onClick={() => setImageSource('location')}
              className={cn(
                'rounded px-2.5 py-1.5 text-xs font-medium transition-colors',
                effectiveMode === 'location' ? 'bg-popover text-popover-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Imagem do local
            </button>
            <button
              type="button"
              onClick={() => setImageSource('custom')}
              className={cn(
                'rounded px-2.5 py-1.5 text-xs font-medium transition-colors',
                effectiveMode === 'custom' ? 'bg-popover text-popover-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Imagem própria
            </button>
          </div>
        </div>
      )}

      {effectiveMode === 'location' ? (
        <div className="space-y-1.5">
          <Label htmlFor="scene-asset">Imagem ou mapa do local</Label>
          <select
            key={locationId}
            id="scene-asset"
            name="assetId"
            required
            value={locationAssetId}
            onChange={(event) => setLocationAssetId(event.target.value)}
            className="h-9 w-full rounded-md border bg-popover px-3 text-sm text-popover-foreground [color-scheme:dark]"
          >
            <option className="bg-popover text-popover-foreground" value="">Escolha uma imagem</option>
            {assets.map((a) => (
              <option className="bg-popover text-popover-foreground" key={a.id} value={a.id}>{a.label}</option>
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
        <Label htmlFor="scene-description">Descrição</Label>
        <Textarea id="scene-description" name="description" rows={2} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="scene-tags">Etiquetas</Label>
        <Input id="scene-tags" name="tags" placeholder="combate, sessão 4" />
      </div>
      <Button className="w-full" disabled={!effectiveAssetId || uploading}>
        {uploading ? 'Enviando imagem...' : 'Criar cena'}
      </Button>
    </form>
  )
}
