'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { PerspectiveCamera } from 'three'
import { hand, typewriter } from '@/components/codex-notebook/notebook-fonts'
import { SurfaceCanvas } from '@/components/surface-3d/surface-board'
import { ARCHIVE_SIZE, BOX } from '@/domain/organizations/archiveBox'
import { assetVariantUrl } from '@/lib/assetUrl'
import { paintDossier, paintLidTop } from './archive-textures'
import { ArchiveBoxModel, ArchiveLights, ArchiveTabletop } from './org-archive-scene'
import { webglAvailable } from './webgl-available'

export type CatalogArchiveEntry = { id: string; title: string; kind: string }

const fonts = { hand: hand.style.fontFamily, type: typewriter.style.fontFamily }

export default function OrgArchiveCatalogScene({ entries, onSelect, onShown, onUnavailable }: {
  entries: CatalogArchiveEntry[]
  onSelect: (id: string) => void
  onShown: () => void
  onUnavailable: () => void
}) {
  return <ArchivePreviewCanvas onUnavailable={onUnavailable}>
    <CatalogBoxes entries={entries} onSelect={onSelect} onShown={onShown} />
  </ArchivePreviewCanvas>
}

function ArchivePreviewCanvas({ onUnavailable, children }: {
  onUnavailable: () => void
  children: ReactNode
}) {
  const [supported] = useState(webglAvailable)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!supported) {
      onUnavailable()
      return
    }
    let active = true
    void Promise.all([
      document.fonts.load(`40px ${fonts.hand}`),
      document.fonts.load(`40px ${fonts.type}`),
      document.fonts.load(`bold 40px ${fonts.type}`),
    ]).catch(() => undefined).then(() => { if (active) setReady(true) })
    return () => { active = false }
  }, [supported, onUnavailable])

  return ready ? <SurfaceCanvas background="#1b1d1c">{children}</SurfaceCanvas> : null
}

export function OrgArchiveEditorScene({ title, kind, coverId, onShown, onUnavailable }: {
  title: string
  kind: string
  coverId?: string
  onShown: () => void
  onUnavailable: () => void
}) {
  return <ArchivePreviewCanvas onUnavailable={onUnavailable}>
    <DraftArchive title={title} kind={kind} coverId={coverId} onShown={onShown} />
  </ArchivePreviewCanvas>
}

function DraftArchive({ title, kind, coverId, onShown }: { title: string; kind: string; coverId?: string; onShown: () => void }) {
  const { camera, size } = useThree()
  const seen = useRef(false)
  const [cover, setCover] = useState<{ id: string; image: HTMLImageElement }>()
  const lid = useMemo(() => ({ top: paintLidTop(title, kind ? [{ label: 'CLASSE', value: kind }] : [], fonts) }), [title, kind])
  const image = cover?.id === coverId ? cover?.image : undefined
  const dossier = useMemo(() => paintDossier(image ?? null, title, kind, [], fonts), [image, title, kind])

  useEffect(() => () => lid.top.dispose(), [lid])
  useEffect(() => () => dossier.dispose(), [dossier])
  useEffect(() => {
    if (!coverId) return
    const image = new Image()
    image.onload = () => setCover({ id: coverId, image })
    image.src = assetVariantUrl(coverId)
    return () => { image.onload = null }
  }, [coverId])

  useLayoutEffect(() => {
    const perspective = camera as PerspectiveCamera
    const tan = Math.tan(perspective.fov * Math.PI / 360)
    const aspect = size.width / Math.max(size.height, 1)
    camera.position.set(0, 0, BOX.depth + Math.max(2.15, 3.45 / Math.max(.1, aspect)) / (2 * tan))
    camera.lookAt(0, 0, 0)
  }, [camera, size.height, size.width])

  useFrame(() => {
    if (seen.current || size.width <= 1 || size.height <= 1) return
    seen.current = true
    onShown()
  })

  return <>
    <ArchiveLights />
    <ArchiveTabletop />
    <ArchiveBoxModel box={{ x: -.6, y: 0 }} lid={lid} />
    <mesh position={[.95, .12, .008]} rotation={[0, 0, -.035]} receiveShadow>
      <planeGeometry args={[ARCHIVE_SIZE.dossier.w, ARCHIVE_SIZE.dossier.h]} />
      <meshStandardMaterial map={dossier} roughness={.9} />
    </mesh>
  </>
}

function CatalogBoxes({ entries, onSelect, onShown }: {
  entries: CatalogArchiveEntry[]
  onSelect: (id: string) => void
  onShown: () => void
}) {
  const { camera, size, gl } = useThree()
  const seen = useRef(false)
  const aspect = size.width / Math.max(size.height, 1)
  const columns = Math.max(1, Math.min(entries.length, aspect < .85 ? 1 : 2))
  const rows = Math.max(1, Math.ceil(entries.length / columns))
  const stepX = BOX.w + .65
  const stepY = BOX.h + .5

  useLayoutEffect(() => {
    const perspective = camera as PerspectiveCamera
    const halfVertical = Math.tan(perspective.fov * Math.PI / 360)
    const width = columns * stepX + .45
    const height = rows * stepY + 1.5
    camera.position.set(0, 0, BOX.depth + Math.max(height, width / Math.max(aspect, .1)) / (2 * halfVertical))
    camera.lookAt(0, 0, 0)
  }, [camera, columns, rows, aspect, stepX, stepY])

  useFrame(() => {
    if (seen.current || size.width <= 1 || size.height <= 1) return
    seen.current = true
    onShown()
  })

  useEffect(() => () => { gl.domElement.style.cursor = '' }, [gl, entries])

  return <>
    <ArchiveLights />
    <ArchiveTabletop />
    {entries.map((entry, index) => <CatalogBox key={entry.id} entry={entry}
      x={(index % columns - (columns - 1) / 2) * stepX}
      y={((rows - 1) / 2 - Math.floor(index / columns)) * stepY}
      onHover={(hovering) => { gl.domElement.style.cursor = hovering ? 'pointer' : '' }}
      onSelect={() => onSelect(entry.id)} />)}
  </>
}

function CatalogBox({ entry, x, y, onSelect, onHover }: {
  entry: CatalogArchiveEntry
  x: number
  y: number
  onSelect: () => void
  onHover: (hovering: boolean) => void
}) {
  const lid = useMemo(() => ({ top: paintLidTop(entry.title,
    entry.kind ? [{ label: 'CLASSE', value: entry.kind }] : [], fonts) }), [entry.title, entry.kind])
  useEffect(() => () => lid.top.dispose(), [lid])
  return <ArchiveBoxModel box={{ x, y }} lid={lid}
    onPointerOver={(event) => { event.stopPropagation(); onHover(true) }}
    onPointerOut={() => onHover(false)}
    onClick={(event) => { event.stopPropagation(); onSelect() }} />
}
