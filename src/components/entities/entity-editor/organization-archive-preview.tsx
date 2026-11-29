'use client'

import dynamic from 'next/dynamic'
import { useCallback, useDeferredValue, useState } from 'react'
import { Archive } from 'lucide-react'
import { typewriter } from '@/components/codex-notebook/notebook-fonts'
import archiveStyles from '@/components/org-archive/org-archive.module.css'
import styles from './organization-archive-editor.module.css'

const Scene = dynamic(() => import('@/components/org-archive/org-archive-catalog-scene')
  .then(module => module.OrgArchiveEditorScene), { ssr: false })

export function OrganizationArchivePreview({ title, kind, coverId }: { title: string; kind: string; coverId?: string }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const show = useCallback(() => setStatus('ready'), [])
  const unavailable = useCallback(() => setStatus('unavailable'), [])
  const previewTitle = useDeferredValue(title)

  return <section className={`${styles.preview} ${typewriter.variable}`} aria-label="Prévia da caixa-arquivo">
    <div aria-hidden="true" className={styles.scene}>
      <Scene title={previewTitle} kind={kind} coverId={coverId} onShown={show} onUnavailable={unavailable} />
    </div>
    <div className={`${archiveStyles.titleLabel} ${styles.title}`}>
      <small>Organização</small>
      <strong>{title}</strong>
    </div>
    {status === 'loading' && <div className={archiveStyles.loading} role="status">Abrindo o arquivo…</div>}
    {status === 'unavailable' && <p className={styles.unavailable}><Archive aria-hidden="true" />
      Prévia 3D indisponível
    </p>}
  </section>
}
