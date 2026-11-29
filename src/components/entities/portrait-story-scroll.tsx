'use client'

import { useRef, type ReactNode } from 'react'
import styles from './portrait-entity-page.module.css'

/** Rolagem a partir da qual o cabeçalho sobe, e abaixo da qual volta (folga evita tremer). */
const LIFT_AT = 24
const DROP_AT = 4

/**
 * Caixa de leitura do conteúdo do personagem. Ao descer o texto, marca a composição com
 * `data-reading`, e o CSS sobe o nome, a ficha e a coluna lateral para sobrar espaço de leitura;
 * o retrato não se move.
 */
export function PortraitStoryScroll({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)

  function onScroll() {
    const element = ref.current
    const composition = element?.closest<HTMLElement>(`.${styles.composition}`)
    if (!element || !composition) return
    const reading = composition.dataset.reading === 'true'
    if (!reading && element.scrollTop > LIFT_AT) composition.dataset.reading = 'true'
    else if (reading && element.scrollTop <= DROP_AT) delete composition.dataset.reading
  }

  return <div ref={ref} onScroll={onScroll} className={styles.storyScroll} tabIndex={0} aria-label="Conteúdo do personagem">
    {children}
  </div>
}
