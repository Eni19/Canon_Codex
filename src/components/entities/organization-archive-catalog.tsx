'use client'

import dynamic from 'next/dynamic'
import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { typewriter } from '@/components/codex-notebook/notebook-fonts'
import deskStyles from '@/components/org-archive/org-archive-desk.module.css'
import archiveStyles from '@/components/org-archive/org-archive.module.css'
import type { Entity } from '@/domain/entities/entity'
import { assetVariantUrl } from '@/lib/assetUrl'
import { EntityTypeIcon } from './entity-type-icon'
import styles from './organization-archive-catalog.module.css'

const ArchiveScene = dynamic(() => import('@/components/org-archive/org-archive-catalog-scene'), { ssr: false })
const PAGE_SIZE = 4

export function OrganizationArchiveCatalog({ entries, total, title, icon, toolbar, createButton, searchKey, breadcrumbs }: {
  entries: Entity[]
  total: number
  title: string
  icon: string
  searchKey: string
  toolbar: ReactNode
  createButton?: ReactNode
  breadcrumbs?: ReactNode
}) {
  const router = useRouter()
  const [paging, setPaging] = useState({ searchKey, page: 0 })
  const [sceneStatus, setSceneStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const markUnavailable = useCallback(() => setSceneStatus('unavailable'), [])
  const pageCount = Math.max(1, Math.ceil(entries.length / PAGE_SIZE))
  const current = Math.min(paging.searchKey === searchKey ? paging.page : 0, pageCount - 1)
  const setPage = (page: number) => setPaging({ searchKey, page })
  const visible = entries.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE)
  const sceneEntries = visible.map(({ id, title, properties }) => ({
    id, title, kind: typeof properties.organizationType === 'string' ? properties.organizationType : '',
  }))

  return <section className={`${archiveStyles.room} ${styles.catalog} ${deskStyles.palette} ${typewriter.variable}`} aria-label={title}>
    {sceneStatus !== 'unavailable' && <div className={styles.scene} aria-hidden="true">
      <ArchiveScene entries={sceneEntries} onShown={() => setSceneStatus('ready')}
        onUnavailable={markUnavailable} onSelect={(id) => router.push(`/entity/${id}`)} />
    </div>}
    <header className={styles.header}>
      {breadcrumbs && <div className={styles.breadcrumbs}>{breadcrumbs}</div>}
      <div className={styles.title}>
        <EntityTypeIcon name={icon} />
        <h1>{title}</h1>
      </div>
      <div className={styles.tools}>{toolbar}{createButton}</div>
    </header>
    {sceneStatus === 'loading' ? <div className={archiveStyles.loading} role="status">Abrindo organizações…</div>
      : entries.length === 0 ? <div className={styles.empty} role="status">
        <EntityTypeIcon name={icon} />
        <strong>{total ? 'Nenhuma organização encontrada' : 'O arquivo está vazio'}</strong>
        <p>{total ? 'Tente outro nome, apelido ou tag.' : 'Use Nova entidade para criar a primeira organização.'}</p>
      </div> : <footer className={styles.footer}>
        <ul className={styles.links} aria-label="Fichas das organizações">
          {visible.map(entry => <li key={entry.id}>
            <Link href={`/entity/${entry.id}`} prefetch={false} aria-label={`Abrir ficha institucional de ${entry.title}`}>
              {entry.title}
              {entry.coverAssetId && <span className={styles.seal}>
                <Image src={assetVariantUrl(entry.coverAssetId)} alt="" fill sizes="24px" className="object-contain" />
              </span>}
            </Link>
          </li>)}
        </ul>
        {pageCount > 1 && <nav className={styles.pagination} aria-label="Páginas de organizações">
          <button type="button" aria-disabled={current === 0} onClick={() => current > 0 && setPage(current - 1)}>Anterior</button>
          <span role="status">Página {current + 1} de {pageCount}</span>
          <button type="button" aria-disabled={current + 1 === pageCount} onClick={() => current + 1 < pageCount && setPage(current + 1)}>Próxima</button>
        </nav>}
      </footer>}
  </section>
}
