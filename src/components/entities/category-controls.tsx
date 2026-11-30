'use client'

import Link from 'next/link'
import { Plus, Search, X } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import styles from './category-controls.module.css'

const subscribe = () => () => {}

export function CategoryControls({ category, query, onQuery, onCreate }: {
  category: { id: string; pluralLabel: string }
  query: string
  onCreate?: () => void
  onQuery: (value: string) => void
}) {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false)
  if (!mounted) return null

  return createPortal(
    <div className={styles.controls} role="group" aria-label={category.pluralLabel}>
      <label className={styles.search} data-filled={Boolean(query)}>
        <Search aria-hidden="true" />
        <input type="search" aria-label={`Pesquisar em ${category.pluralLabel} por nome, apelido ou tag`}
          placeholder="Pesquisar por nome, apelido ou tag" value={query}
          onChange={event => onQuery(event.target.value)} />
        {query && <button type="button" aria-label="Limpar busca" onClick={() => onQuery('')}><X aria-hidden="true" /></button>}
      </label>
      <Link className={styles.create} href={`/${category.id}/new`} aria-label="Nova entidade" onNavigate={onCreate}>
        <Plus aria-hidden="true" /><span>Nova entidade</span>
      </Link>
    </div>,
    document.body,
  )
}
