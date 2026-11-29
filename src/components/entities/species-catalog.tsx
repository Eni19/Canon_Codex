'use client'

import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { typewriter } from '@/components/codex-notebook/notebook-fonts'
import type { Entity } from '@/domain/entities/entity'
import { cn } from '@/lib/utils'
import styles from './species-catalog.module.css'

const Scene = dynamic(() => import('./species-catalog-scene'), { ssr: false })

export type DrawerPosition = { selectedId: string; scrollLeft: number }

export function SpeciesCatalog({ groups, title, toolbar, createButton, breadcrumbs, position, onOpen, matchIds }: {
  groups: Array<{ label: string; items: Entity[] }>
  title: string
  toolbar: ReactNode
  createButton?: ReactNode
  breadcrumbs?: ReactNode
  position?: DrawerPosition
  onOpen: (position: DrawerPosition) => void
  matchIds?: ReadonlySet<string>
}) {
  const router = useRouter()
  const drawer = useRef<HTMLDivElement>(null)
  const entries = groups.flatMap(group => group.items.map(entity => ({ entity, group: group.label })))

  useLayoutEffect(() => {
    if (position && drawer.current) drawer.current.scrollLeft = position.scrollLeft
  }, [position])

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>) {
    const tabs = Array.from(drawer.current?.querySelectorAll<HTMLButtonElement>('button[data-record-id]') ?? [])
    const index = tabs.indexOf(event.currentTarget)
    const destination = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 }[event.key]
    if (destination === undefined) return
    event.preventDefault()
    tabs[Math.max(0, Math.min(destination, tabs.length - 1))]?.focus()
  }

  return <section data-species-notebook className={cn(styles.workspace, typewriter.variable)}>
    <header className={styles.header}>
      {breadcrumbs}
      <h1 className={styles.category}>{title}</h1>
      <div className={styles.controls}>{toolbar}{createButton}</div>
      <p className={styles.status} role="status">
        {matchIds?.size === 0 ? 'Nenhum verbete encontrado.' : `${matchIds?.size ?? entries.length} verbete(s)`}
      </p>
    </header>
    <div className={styles.stage}>
      <div className={styles.scene} aria-hidden="true"><Scene /></div>
      <div className={styles.cabinet}>
        <div className={styles.drawer} ref={drawer} role="group" aria-label="Abas de espécies e povos">
          {entries.length ? entries.map(({ entity, group }) => <button key={entity.id} type="button"
            className={styles.divider}
            data-record-id={entity.id}
            data-match={matchIds?.has(entity.id)}
            aria-current={position?.selectedId === entity.id ? 'true' : undefined}
            aria-labelledby={`species-label-${entity.id}`}
            onKeyDown={moveFocus}
            onClick={() => {
              onOpen({ selectedId: entity.id, scrollLeft: drawer.current?.scrollLeft ?? 0 })
              router.push(`/entity/${entity.id}`)
            }}>
            <span className={styles.tab} id={`species-label-${entity.id}`}>{entity.title}</span>
            <span className={styles.kind} aria-hidden="true">{group}</span>
          </button>) : <div className={styles.blank}>Use Nova entidade para criar o primeiro verbete.</div>}
        </div>
      </div>
    </div>
  </section>
}
