'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { hand, typewriter } from '@/components/codex-notebook/notebook-fonts'
import { loadImage } from '@/components/evidence-wall/wall-image'
import { webglAvailable } from '@/components/org-archive/webgl-available'
import { bringToFront, tilt, type SurfaceLayout } from '@/domain/canvas/surfaceLayout'
import { NOTE_COLORS, paintNote, paintSheet } from '@/components/evidence-wall/wall-textures'
import { BENCH_SIZE, caliperReading, defaultBenchLayout } from '@/domain/objects/objectBench'
import { assetVariantUrl } from '@/lib/assetUrl'
import { paintLcd, paintSpecimen } from './bench-textures'
import Scene, { type BenchPiece } from './object-bench-scene'
import styles from './object-bench.module.css'

type Entry = { id: string; title: string; figure: string; coverAssetId?: string }
const noop = () => {}

export default function ObjectCatalogBench({ entries, draftDimensions }: { entries: Entry[]; draftDimensions?: string }) {
  const preview = draftDimensions !== undefined
  const router = useRouter()
  const [supported] = useState(webglAvailable)
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [cursor, setCursor] = useState('')
  const [shown, setShown] = useState(false)
  const [page, setPage] = useState<{ entries: Entry[]; pieces: BenchPiece[]; layout: SurfaceLayout; display?: { idle: ReturnType<typeof paintLcd>; reading: ReturnType<typeof paintLcd> } }>()

  useEffect(() => {
    if (!supported) return
    let active = true
    const pieces: BenchPiece[] = []
    void (async () => {
      const fonts = { hand: hand.style.fontFamily, type: typewriter.style.fontFamily }
      await Promise.all([document.fonts.load(`40px ${fonts.hand}`), document.fonts.load(`bold 40px ${fonts.type}`)])
        .catch(() => undefined)
      const photos = await Promise.all(entries.map(entry => entry.coverAssetId
        ? loadImage(assetVariantUrl(entry.coverAssetId)) : Promise.resolve(null)))
      if (!active) return
      const layout: SurfaceLayout = {}
      entries.forEach((entry, index) => {
        const row = Math.floor(index / 2)
        const count = Math.min(2, entries.length - row * 2)
        layout[entry.id] = {
          x: (index % 2 - (count - 1) / 2) * 1.22,
          y: entries.length > 2 ? (row === 0 ? .48 : -.48) : 0,
          rotation: tilt(entry.id, .025),
          order: index,
        }
        pieces.push({ id: entry.id, kind: 'specimen', label: entry.title, size: BENCH_SIZE.specimen,
          texture: paintSpecimen(photos[index], entry.title, entry.figure, fonts), roughness: .6, curl: 'paper' })
      })
      if (preview) {
        const entry = entries[0]
        pieces.push(
          { id: 'caliper', kind: 'caliper', label: 'Paquímetro', size: BENCH_SIZE.caliper },
          { id: 'loupe', kind: 'loupe', label: 'Lupa', size: BENCH_SIZE.loupe },
          { id: 'notes', kind: 'note', label: 'Identificação', size: BENCH_SIZE.note, curl: 'note',
            texture: paintNote('Identificação', [{ label: 'Tipo', text: entry?.figure || '—' },
              { label: 'Dimensões', text: draftDimensions || '—' }], NOTE_COLORS[0], fonts) },
          { id: 'report', kind: 'sheet', label: 'Relatório', size: BENCH_SIZE.sheet,
            texture: paintSheet('Conteúdo', [], 1, 1, fonts, 'draft-report', 'RELATÓRIO DE CONSERVAÇÃO') },
        )
        const reading = caliperReading(draftDimensions)
        const display = { idle: paintLcd('0,00', reading?.unit ?? 'mm'),
          reading: paintLcd(reading?.value ?? '- - -', reading?.unit ?? '') }
        setPage(previous => ({ entries, pieces, layout: previous?.layout ?? defaultBenchLayout(pieces), display }))
      } else {
        setPage({ entries, pieces, layout })
      }
    })()
    return () => {
      active = false

    }
  }, [draftDimensions, entries, preview, supported])

  const { pieces: textures, display } = page ?? {}
  useEffect(() => () => {
    textures?.forEach(piece => piece.texture?.dispose())
    display?.idle.dispose()
    display?.reading.dispose()
  }, [textures, display])

  if (!supported) return preview ? <p className={styles.loading} role="status">Prévia 3D indisponível</p> : null
  const current = page && (preview || page.entries === entries) ? page : undefined

  function move(id: string, x: number, y: number) {
    setPage(previous => {
      const position = previous?.layout[id]
      if (!previous || (!preview && previous.entries !== entries) || !position) return previous
      return { ...previous, layout: bringToFront({ ...previous.layout, [id]: { ...position, x, y } }, id) }
    })
  }

  return <div className={styles.stage} style={{ cursor }} aria-hidden="true">
    <Scene catalog fixedView={preview} caliperDisplay={current?.display} pieces={current?.pieces ?? []} layout={current?.layout ?? {}} details={[]}
      focusId={null} reduced={reduced} onDrop={move} onDetail={noop} onBackground={noop}
      onSelect={preview ? noop : id => router.push(`/entity/${id}`)} onCursor={setCursor} onShown={() => setShown(true)} />
    {(!shown || !current) && <div className={styles.loading}>Abrindo a bancada…</div>}
  </div>
}
