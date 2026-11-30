'use client'

import dynamic from 'next/dynamic'
import { useDeferredValue, useMemo } from 'react'
import { hand, typewriter } from '@/components/codex-notebook/notebook-fonts'
import wallStyles from '@/components/evidence-wall/evidence-wall.module.css'
import styles from './organization-archive-editor.module.css'

const Wall = dynamic(() => import('@/components/evidence-wall/evidence-catalog-wall'), { ssr: false })

export function EvidenceEditorPreview({ title, coverId }: { title: string; coverId?: string }) {
  const previewTitle = useDeferredValue(title)
  const entries = useMemo(() => [{ id: 'draft-cover', title: previewTitle, coverAssetId: coverId }], [previewTitle, coverId])

  return <section className={`${styles.preview} ${hand.variable} ${typewriter.variable}`} aria-label="Prévia da parede de evidências">
    <Wall entries={entries} preview />
    <div className={styles.title}><strong className={wallStyles.titleTape}>{title}</strong></div>
  </section>
}
