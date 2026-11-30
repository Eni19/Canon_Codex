'use client'

import { Pencil } from 'lucide-react'
import { PageProjectionButton } from '@/components/projection/page-projection-button'
import { SpeciesFieldSheet, SpeciesSheetTitle, SpeciesSheetActions, speciesSheetIsDirty } from './species-field-sheet'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { hand, typewriter } from '@/components/codex-notebook/notebook-fonts'
import type { Entity } from '@/domain/entities/entity'
import { cn } from '@/lib/utils'
import styles from './species-catalog.module.css'

const Scene = dynamic(() => import('./species-catalog-scene'), { ssr: false })

export type DrawerPosition = { selectedId: string; scrollLeft: number }

export function SpeciesCatalog({ groups, title, toolbar, breadcrumbs, position, onOpen, matchIds, activeId, sheet, editing, creating, standalone }: {
  groups: Array<{ label: string; items: Entity[] }>
  title: string
  toolbar: ReactNode
  breadcrumbs?: ReactNode
  position?: DrawerPosition
  onOpen: (position: DrawerPosition) => void
  activeId?: string
  sheet?: ReactNode
  editing?: boolean
  creating?: boolean
  standalone?: boolean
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
  if (closing && !activeId && !creating) setClosing(false)
  const active = entries.find(entity => entity.id === activeId)
  const [actionHost, setActionHost] = useState<HTMLDivElement | null>(null)
  const [draftTitle, setDraftTitle] = useState('')
  const [departure, setDeparture] = useState<string>()
  const confirmation = useRef<HTMLDialogElement>(null)
  const open = Boolean(active || creating)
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
    if (!departure) return
    const dialog = confirmation.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [departure])

  useEffect(() => {
    if (!closing || !open) return
    const timeout = window.setTimeout(() => router.replace('/species', { scroll: false }),
      matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 350)
    return () => window.clearTimeout(timeout)
  }, [open, closing, router])

  function leave(href: string, confirmed = false) {
    if (closing) return
    const editor = sheetRef.current?.querySelector('[data-sheet-editor]')
    if (editor?.getAttribute('aria-busy') === 'true') return
    if (!confirmed && speciesSheetIsDirty(sheetRef.current)) {
      setDeparture(href)
      return
    }
    if (href !== '/species') {
      router.replace(href, { scroll: false })
      return
    }
    if (active) {
      const label = document.getElementById(`species-label-${active.id}`)
      if (label) {
        previousTitle.current = { id: active.id, rect: label.getBoundingClientRect() }
        transition.current?.cancel()
      }
    }
    setClosing(true)
  }

  const guardLink = useEffectEvent((event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0 || !(event.target instanceof Element)) return
    const anchor = event.target.closest<HTMLAnchorElement>('a[href]')
    if (!anchor || anchor.origin !== location.origin || anchor.target || anchor.hasAttribute('download') ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const href = anchor.pathname + anchor.search + anchor.hash
    if (href === location.pathname + location.search + location.hash) return
    if (href === '/species' || speciesSheetIsDirty(sheetRef.current)) {
      event.preventDefault()
      leave(href)
    }
  })

  useEffect(() => {
    if (!open) return
    const capture = (event: MouseEvent) => guardLink(event)
    document.addEventListener('click', capture, true)
    return () => document.removeEventListener('click', capture, true)
  }, [open])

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
      <div className={styles.breadcrumb}>{breadcrumbs}{open && <span>› {creating ? 'Novo registro' : active?.title}</span>}</div>
      <h1 className={styles.category}><small>Catálogo do arquivo</small>{title}</h1>
      <div className={styles.controls}>{toolbar}</div>
    </header>
    <div className={styles.stage}
      onPointerMove={event => {
        if (open || event.pointerType === 'touch' ||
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
      <div className={styles.cabinet} data-sheet-open={open} aria-hidden={open || undefined}>
        <div className={styles.drawer} ref={drawer} data-species-drawer tabIndex={open ? -1 : undefined} role="group" aria-label="Abas de espécies e povos">
          {entries.length ? entries.map(entity => <button key={entity.id} type="button"
            className={styles.divider}
            tabIndex={open ? -1 : undefined}
            aria-disabled={open ? true : undefined}
            data-sheet-title={activeId === entity.id || undefined}
            data-record-id={entity.id}
            data-match={matchIds?.has(entity.id)}
            aria-current={position?.selectedId === entity.id ? 'true' : undefined}
            aria-labelledby={`species-label-${entity.id}`}
            onKeyDown={moveFocus}
            onClick={event => {
              if (open) return
              setClosing(false)
              const label = event.currentTarget.querySelector('span')
              if (label) previousTitle.current = { id: entity.id, rect: label.getBoundingClientRect() }
              onOpen({ selectedId: entity.id, scrollLeft: drawer.current?.scrollLeft ?? 0 })
              router.push(`/species?record=${encodeURIComponent(entity.id)}`, { scroll: false })
            }}>
            <span className={styles.tab} title={entity.title} id={`species-label-${entity.id}`}>{editing && activeId === entity.id && draftTitle.trim() ? draftTitle.trim() : entity.title}</span>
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
      {open && <SpeciesFieldSheet mode={creating ? 'create' : editing ? 'edit' : 'read'}
        title={(creating || editing) && draftTitle.trim() ? draftTitle.trim() : active?.title ?? 'Novo registro'}
        titleId={active ? `species-label-${active.id}` : undefined}
        titleSlot={titleSlot} sheetRef={sheetRef} closing={closing} onEscape={() => leave('/species')}
        actions={active && !editing && <>
          <button type="button" className={styles.stow} onClick={() => leave('/species')}>Guardar ficha</button>
          <button type="button" onClick={() => {
            setDraftTitle('')
            router.replace(standalone ? `/entity/${active.id}/edit` : `${recordUrl}&mode=edit`, { scroll: false })
          }}><Pencil size={16} />Editar</button>
          <PageProjectionButton entityId={active.id} inline />
        </>}>
        <SpeciesSheetActions.Provider value={actionHost}>
          <SpeciesSheetTitle.Provider value={setDraftTitle}>{sheet}</SpeciesSheetTitle.Provider>
        </SpeciesSheetActions.Provider>
      </SpeciesFieldSheet>}
      <dialog className={styles.discard} ref={confirmation} onClose={() => setDeparture(undefined)}>
        <h2>Descartar alterações?</h2>
        <p>As alterações desta ficha ainda não foram salvas.</p>
        <div className={styles.sheetActions}>
          <button type="button" autoFocus onClick={() => confirmation.current?.close()}>Continuar escrevendo</button>
          <button type="button" onClick={() => {
            confirmation.current?.close()
            if (departure) leave(departure, true)
          }}>Descartar</button>
        </div>
      </dialog>
    </div>
    <div ref={setActionHost} />
  </section>
}
