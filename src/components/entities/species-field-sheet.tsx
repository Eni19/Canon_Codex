'use client'

import { createContext, type ReactNode, type Ref } from 'react'
import styles from './species-catalog.module.css'

export const SPECIES_DIRTY_CHECK = 'species-sheet-dirty-check'

export function speciesSheetIsDirty(root: HTMLElement | null) {
  const form = root?.querySelector('form[data-species-form]')
  return form ? !form.dispatchEvent(new Event(SPECIES_DIRTY_CHECK, { cancelable: true })) : false
}

export const SpeciesSheetActions = createContext<HTMLElement | null>(null)
export const SpeciesSheetTitle = createContext<(title: string) => void>(() => {})

export function SpeciesFieldSheet({ mode, title, titleId, titleSlot, sheetRef, closing, actions, children, onEscape }: {
  mode: 'read' | 'edit' | 'create'
  title: string
  titleId?: string
  titleSlot: Ref<HTMLDivElement>
  sheetRef: Ref<HTMLElement>
  closing: boolean
  actions?: ReactNode
  children: ReactNode
  onEscape: () => void
}) {
  return <article className={styles.sheet} data-closing={closing} tabIndex={-1}
    aria-labelledby={titleId ?? 'species-new-title'} ref={sheetRef}
    onKeyDown={event => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault()
        onEscape()
      }
    }}>
    <header className={styles.sheetHeader}>
      <div className={styles.titleSlot} ref={titleSlot} aria-hidden="true">{title}</div>
      {!titleId && <h2 className={styles.newTitle} id="species-new-title">{title}</h2>}
      {actions && <div className={styles.sheetActions}>{actions}</div>}
    </header>
    <div className={styles.sheetScroll}>
      <div className={mode === 'read' ? styles.sheetLeaves : styles.editSheet}>{children}</div>
    </div>
  </article>
}
