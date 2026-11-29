'use client'

import { SurfaceCanvas } from '@/components/surface-3d/surface-board'
import { ArchiveLights, ArchiveTabletop } from '@/components/org-archive/org-archive-scene'
import { webglAvailable } from '@/components/org-archive/webgl-available'

export default function SpeciesCatalogScene() {
  if (!webglAvailable()) return null
  return <SurfaceCanvas background="#1b1d1c" frameloop="demand">
    <ArchiveLights />
    <ArchiveTabletop />
  </SurfaceCanvas>
}
