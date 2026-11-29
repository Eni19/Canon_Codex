'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { hand, typewriter } from '@/components/codex-notebook/notebook-fonts'
import { webglAvailable } from '@/components/org-archive/webgl-available'
import { assetVariantUrl } from '@/lib/assetUrl'
import Scene, { type WallPiece } from './evidence-wall-scene'
import { loadImage } from './wall-image'
import { NOTE_COLORS, paintNote, paintPolaroid, paintSheet } from './wall-textures'
import styles from './evidence-wall.module.css'

export type EvidenceCover = { id: string; title: string; coverAssetId?: string }

const noop = () => {}
const previewStrings: Array<[string, string]> = [['draft-cover', 'draft-report'], ['draft-cover', 'draft-notes']]

export default function EvidenceCatalogWall({ entries, preview = false }: { entries: EvidenceCover[]; preview?: boolean }) {
  const router = useRouter()
  const [supported] = useState(webglAvailable)
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [page, setPage] = useState<{ entries: EvidenceCover[]; pieces: WallPiece[] }>()
  const pieces = page && (preview || page.entries === entries) ? page.pieces : []
  const [shown, setShown] = useState(false)
  const [cursor, setCursor] = useState('')

  useEffect(() => {
    if (!supported) return
    let active = true
    const painted: WallPiece[] = []
    void (async () => {
      const fonts = { hand: hand.style.fontFamily, type: typewriter.style.fontFamily }
      await document.fonts.load(`40px ${fonts.hand}`).catch(() => undefined)
      const photos = await Promise.all(entries.map(entry => entry.coverAssetId
        ? loadImage(assetVariantUrl(entry.coverAssetId))
        : Promise.resolve(null)))
      if (!active) return
      entries.forEach((entry, index) => painted.push({
        id: entry.id, kind: 'cover', label: entry.title,
        texture: paintPolaroid(photos[index], entry.title, fonts, entry.id),
      }))
      if (preview) painted.push(
        { id: 'draft-report', kind: 'sheet', label: 'Relatório',
          texture: paintSheet('Conteúdo', [], 1, 1, fonts, 'draft-report') },
        { id: 'draft-notes', kind: 'note', label: 'Propriedades',
          texture: paintNote('Propriedades', [{ text: 'Formato' }, { text: 'Tipo de evidência' }], NOTE_COLORS[0], fonts) },
      )
      setPage({ entries, pieces: painted })
    })()
    return () => {
      active = false

    }
  }, [entries, preview, supported])

  useEffect(() => () => page?.pieces.forEach(piece => piece.texture.dispose()), [page])

  if (!supported) return preview ? <p className={styles.loading} role="status">Prévia 3D indisponível</p> : null

  return <div className={styles.stage} style={{ cursor: preview ? undefined : cursor }} aria-hidden="true">
    <Scene catalog pieces={pieces} layout={{}} strings={preview ? previewStrings : []} focusId={null} reduced={reduced}
      onDrop={noop} onBackground={noop} onSelect={preview ? noop : id => router.push(`/entity/${id}`)}
      onCursor={setCursor} onShown={() => setShown(true)} />
    {!shown && <div className={styles.loading}>{preview ? 'Abrindo a parede…' : 'Abrindo o catálogo…'}</div>}
  </div>
}
