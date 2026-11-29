'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useMemo, useState, type ReactNode } from 'react'
import { hand, typewriter } from '@/components/codex-notebook/notebook-fonts'
import type { Entity } from '@/domain/entities/entity'
import wallStyles from '@/components/evidence-wall/evidence-wall.module.css'
import benchStyles from '@/components/object-bench/object-bench.module.css'
import styles from './visual-catalog.module.css'

const Wall = dynamic(() => import('@/components/evidence-wall/evidence-catalog-wall'), { ssr: false })
const Bench = dynamic(() => import('@/components/object-bench/object-catalog-bench'), { ssr: false })
const PAGE_SIZE = 4

export function VisualCatalog({ kind, entries, total, title, toolbar, createButton, breadcrumbs, searchKey }: {
  kind: 'evidence' | 'artifact'
  entries: Entity[]
  total: number
  title: string
  toolbar: ReactNode
  createButton?: ReactNode
  breadcrumbs?: ReactNode
  searchKey: string
}) {
  const objects = kind === 'artifact'
  const [paging, setPaging] = useState({ searchKey, page: 0 })
  const pageCount = Math.max(1, Math.ceil(entries.length / PAGE_SIZE))
  const page = Math.min(paging.searchKey === searchKey ? paging.page : 0, pageCount - 1)
  const visible = useMemo(() => entries.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
    .map(({ id, title, coverAssetId, properties }) => ({
      id, title, coverAssetId, figure: typeof properties.artifactType === 'string' ? properties.artifactType : '',
    })), [entries, page])
  const goTo = (next: number) => setPaging({ searchKey, page: next })

  return <section className={`${styles.catalog} ${objects ? benchStyles.room : wallStyles.room} ${hand.variable} ${typewriter.variable}`} aria-label={title}>
    <header className={styles.header}>
      {breadcrumbs}
      <div className={styles.controls}>
        <div className={page === 0 ? styles.heading : 'sr-only'}>
          <p>Catálogo do arquivo</p>
          <h1>{title}</h1>
        </div>
        <div className={styles.tools}>{toolbar}{createButton}</div>
      </div>
    </header>
    <div className={styles.wall}>
      {objects ? <Bench entries={visible} /> : <Wall entries={visible} />}
      {visible.length === 0 && <p className={styles.empty} role="status">
        {objects ? (total ? 'Nenhum objeto encontrado.' : 'Nenhum objeto cadastrado.')
          : (total ? 'Nenhuma evidência encontrada.' : 'Nenhuma evidência cadastrada.')}
      </p>}
    </div>
    {visible.length > 0 && <footer className={styles.footer}>
      <ul className={styles.links} aria-label={`Abrir registros de ${title}`}>
        {visible.map(entry => <li key={entry.id}><Link href={`/entity/${entry.id}`} prefetch={false}>{entry.title}</Link></li>)}
      </ul>
      {pageCount > 1 && <nav className={styles.pages} aria-label="Páginas do catálogo">
        <button type="button" aria-disabled={page === 0} onClick={() => page > 0 && goTo(page - 1)}>Anterior</button>
        <span role="status">Página {page + 1} de {pageCount}</span>
        <button type="button" aria-disabled={page + 1 === pageCount} onClick={() => page + 1 < pageCount && goTo(page + 1)}>Próxima</button>
      </nav>}
    </footer>}
  </section>
}
