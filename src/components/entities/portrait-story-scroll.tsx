'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import styles from './portrait-entity-page.module.css'

/** Quantos pixels de rolagem levam o cabeçalho da posição inicial até o fim da subida. */
const LIFT_DISTANCE = 320

/**
 * Caixa de leitura do conteúdo do personagem. A rolagem do texto define `--reading-progress`
 * (0 a 1) na composição, e o CSS sobe o nome, a ficha e a coluna lateral na mesma proporção,
 * acompanhando o dedo ou a roda do mouse; o retrato não se move. Com pouco texto para rolar,
 * nada sobe, para a caixa não crescer e encolher sob o próprio fim.
 */
export function PortraitStoryScroll({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const frame = useRef(0)

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  function update() {
    const element = ref.current
    const composition = element?.closest<HTMLElement>(`.${styles.composition}`)
    if (!element || !composition) return
    const room = element.scrollHeight - element.clientHeight
    const linear = room > LIFT_DISTANCE ? Math.min(1, element.scrollTop / LIFT_DISTANCE) : 0
    // Começa e termina devagar, para a subida passar quase despercebida.
    const progress = linear * linear * (3 - 2 * linear)
    composition.style.setProperty('--reading-progress', progress.toFixed(4))
  }

  function onScroll() {
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(update)
  }

  return <div ref={ref} onScroll={onScroll} className={styles.storyScroll} tabIndex={0} aria-label="Conteúdo do personagem">
    {children}
  </div>
}
