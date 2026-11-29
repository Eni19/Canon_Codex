'use client'

import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { hand, typewriter } from '@/components/codex-notebook/notebook-fonts'
import type { Entity } from '@/domain/entities/entity'
import { cn } from '@/lib/utils'
import styles from './species-catalog.module.css'

const Scene = dynamic(() => import('./species-catalog-scene'), { ssr: false })

export type DrawerPosition = { selectedId: string; scrollLeft: number }

export function SpeciesCatalog({ groups, title, toolbar, breadcrumbs, position, onOpen, matchIds, activeId, sheet, editing }: {
  groups: Array<{ label: string; items: Entity[] }>
  title: string
  toolbar: ReactNode
  breadcrumbs?: ReactNode
  position?: DrawerPosition
  onOpen: (position: DrawerPosition) => void
  activeId?: string
  sheet?: ReactNode
  editing?: boolean
  matchIds?: ReadonlySet<string>
}) {
  const router = useRouter()
  const drawer = useRef<HTMLDivElement>(null)
  const entries = groups.flatMap(group => group.items)

  useLayoutEffect(() => {
    if (position && drawer.current) drawer.current.scrollLeft = position.scrollLeft
  }, [position])

  const sheetRef = useRef<HTMLElement>(null)
  const titleSlot = useRef<HTMLDivElement>(null)
  const previousTitle = useRef<{ id: string; rect: DOMRect }>(null)
  const lastActive = useRef<string>(undefined)
  const transition = useRef<Animation>(null)
  const [closing, setClosing] = useState(false)
  if (closing && !activeId) setClosing(false)
  const active = entries.find(entity => entity.id === activeId)
  const recordUrl = active ? `/species?record=${encodeURIComponent(active.id)}` : '/species'

  useLayoutEffect(() => {
    const origin = previousTitle.current
    const id = activeId ?? lastActive.current
    lastActive.current = activeId
    if (!id) return
    const label = document.getElementById(`species-label-${id}`)
    if (!label) return

    const placeTitle = () => {
      const target = titleSlot.current?.getBoundingClientRect()
      if (target) {
        label.style.left = `${target.left}px`
        label.style.top = `${target.top}px`
        label.style.width = `${target.width}px`
      }
    }
    if (!activeId) {
      label.style.removeProperty('left')
      label.style.removeProperty('top')
      label.style.removeProperty('width')
    }
    placeTitle()
    const target = label.getBoundingClientRect()
    if (origin?.id === id) {
      const deltaX = origin.rect.left - target.left
      const deltaY = origin.rect.top - target.top
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
      transition.current?.cancel()
      if (!reduced) transition.current = label.animate([
        { transform: `translate(${deltaX}px, ${deltaY}px) scaleX(${origin.rect.width / Math.max(1, target.width)})` },
        { transform: 'none' },
      ], { duration: activeId ? 700 : 330, easing: 'cubic-bezier(.22,.61,.36,1)' })
    }
    previousTitle.current = null
    if (activeId) sheetRef.current?.focus({ preventScroll: true })
    else label.closest('button')?.focus({ preventScroll: true })

    const slot = titleSlot.current
    if (!slot) return
    const observer = new ResizeObserver(placeTitle)
    observer.observe(slot)
    window.addEventListener('resize', placeTitle)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', placeTitle)
    }
  }, [activeId])

  useEffect(() => {
    if (!closing || !activeId) return
    const timeout = window.setTimeout(() => router.replace('/species', { scroll: false }),
      matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 350)
    return () => window.clearTimeout(timeout)
  }, [activeId, closing, router])

  function stow() {
    if (!active || closing) return
    const editor = sheetRef.current?.querySelector('[data-sheet-editor]')
    if (editor?.getAttribute('aria-busy') === 'true') return
    if (editor?.hasAttribute('data-dirty') && !window.confirm('Descartar as alterações não salvas?')) return
    const label = document.getElementById(`species-label-${active.id}`)
    if (label) {
      previousTitle.current = { id: active.id, rect: label.getBoundingClientRect() }
      transition.current?.cancel()
    }
    setClosing(true)
  }

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>) {
    const tabs = Array.from(drawer.current?.querySelectorAll<HTMLButtonElement>('button[data-record-id]') ?? [])
    const index = tabs.indexOf(event.currentTarget)
    const destination = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 }[event.key]
    if (destination === undefined) return
    event.preventDefault()
    tabs[Math.max(0, Math.min(destination, tabs.length - 1))]?.focus()
  }

  const count = matchIds?.size ?? entries.length

  return <section data-species-notebook className={cn(styles.workspace, typewriter.variable, hand.variable)}>
    <header className={styles.header}>
      <div className={styles.breadcrumb}>{breadcrumbs}{active && <span>› {active.title}</span>}</div>
      <h1 className={styles.category}><small>Catálogo do arquivo</small>{title}</h1>
      <div className={styles.controls}>{toolbar}</div>
    </header>
    <div className={styles.stage}
      onPointerMove={event => {
        if (active || event.pointerType === 'touch' ||
          !matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches) return
        const rect = event.currentTarget.getBoundingClientRect()
        event.currentTarget.style.setProperty('--tilt-x', `${(0.5 - (event.clientY - rect.top) / rect.height) * 4}deg`)
        event.currentTarget.style.setProperty('--tilt-y', `${((event.clientX - rect.left) / rect.width - 0.5) * 4}deg`)
      }}
      onPointerLeave={event => {
        event.currentTarget.style.removeProperty('--tilt-x')
        event.currentTarget.style.removeProperty('--tilt-y')
      }}>
      <div className={styles.scene} aria-hidden="true"><Scene /></div>
      <div className={styles.cabinet} data-sheet-open={Boolean(active)}>
        <div className={styles.drawer} ref={drawer} role="group" aria-label="Abas de espécies e povos">
          {entries.length ? entries.map(entity => <button key={entity.id} type="button"
            className={styles.divider}
            tabIndex={active ? -1 : undefined}
            aria-disabled={active ? true : undefined}
            data-sheet-title={activeId === entity.id || undefined}
            data-record-id={entity.id}
            data-match={matchIds?.has(entity.id)}
            aria-current={position?.selectedId === entity.id ? 'true' : undefined}
            aria-labelledby={`species-label-${entity.id}`}
            onKeyDown={moveFocus}
            onClick={event => {
              if (active) return
              setClosing(false)
              const label = event.currentTarget.querySelector('span')
              if (label) previousTitle.current = { id: entity.id, rect: label.getBoundingClientRect() }
              onOpen({ selectedId: entity.id, scrollLeft: drawer.current?.scrollLeft ?? 0 })
              router.push(`/species?record=${encodeURIComponent(entity.id)}`, { scroll: false })
            }}>
            <span className={styles.tab} title={entity.title} id={`species-label-${entity.id}`}>{entity.title}</span>
          </button>) : <div className={styles.blank}>Use Nova entidade para criar o primeiro verbete.</div>}
          {Array.from({ length: Math.max(0, 4 - entries.length) }, (_, index) =>
            <span key={index} className={styles.reserve} aria-hidden="true" />,
          )}
        </div>
        <div className={styles.drawerFront} aria-hidden="true">
          <span className={styles.nameplate}>Expedições</span>
          <span className={styles.pull} />
        </div>
        <p className={styles.status} role="status">
          {matchIds?.size === 0 ? 'Nenhum verbete encontrado.' : `${count} ${count === 1 ? 'verbete' : 'verbetes'}`}
        </p>
      </div>
      {active && <article className={styles.sheet} data-closing={closing} tabIndex={-1}
        aria-labelledby={`species-label-${active.id}`} ref={sheetRef}
        onKeyDown={event => {
          if (event.key === 'Escape' && !event.defaultPrevented) {
            event.preventDefault()
            stow()
          }
        }}>
        <header className={styles.sheetHeader}>
          <div className={styles.titleSlot} ref={titleSlot} aria-hidden="true">{active.title}</div>
          <div className={styles.sheetActions}>
            <button type="button" onClick={stow}>Guardar ficha</button>
            {!editing && <button type="button" onClick={() => router.replace(`${recordUrl}&mode=edit`, { scroll: false })}>Editar</button>}
          </div>
        </header>
        <div className={styles.sheetScroll}>
          <div className={editing ? styles.editSheet : styles.sheetLeaves}>{sheet}</div>
        </div>
      </article>}
    </div>
  </section>
}
