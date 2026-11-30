'use client'

import dynamic from 'next/dynamic'
import { useDeferredValue, useMemo } from 'react'
import { hand, typewriter } from '@/components/codex-notebook/notebook-fonts'
import benchStyles from '@/components/object-bench/object-bench.module.css'
import styles from './organization-archive-editor.module.css'

const Bench = dynamic(() => import('@/components/object-bench/object-catalog-bench'), { ssr: false })

export function ObjectEditorPreview({ title, figure, dimensions, coverId }: {
  title: string
  figure: string
  dimensions: string
  coverId?: string
}) {
  const previewTitle = useDeferredValue(title)
  const previewDimensions = useDeferredValue(dimensions)
  const entries = useMemo(() => [{ id: 'specimen', title: previewTitle, figure, coverAssetId: coverId }],
    [previewTitle, figure, coverId])

  return <section className={`${styles.preview} ${hand.variable} ${typewriter.variable}`} aria-label="Prévia da bancada de objetos">
    <Bench entries={entries} draftDimensions={previewDimensions} />
    <div className={`${styles.title} ${benchStyles.titleLabel}`}>
      <small>Objeto</small><strong>{title}</strong>
    </div>
  </section>
}
