'use client'

import { useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { typewriter } from '@/components/codex-notebook/notebook-fonts'
import { cn } from '@/lib/utils'
import styles from './species-notebook.module.css'

export function SpeciesNotebook({ header, left, right, footer, drawer = false, label, controls, handle, extended, returnHref }: {
  header: ReactNode
  left: ReactNode
  right: ReactNode
  footer?: ReactNode
  drawer?: boolean
  label?: string
  controls?: ReactNode
  handle?: ReactNode
  extended?: boolean
  returnHref?: string
}) {
  const router = useRouter()
  const [closing, setClosing] = useState(false)
  return <div data-species-notebook className={cn(styles.workspace, typewriter.variable)}>
    <div className={styles.layout} data-catalog={drawer || undefined}>
      <header className={styles.header}>{header}</header>
      {controls && <div className={styles.deskControls}>{controls}</div>}
      {!drawer && <div aria-hidden="true" className={styles.drawerBehind} />}
      <article data-extended={extended || undefined} data-closing={closing || undefined} className={cn(styles.book, drawer ? styles.drawer : styles.fieldSheet)}>
        {label && <div aria-hidden="true" className={styles.fileTab}>{label}</div>}
        <div className={styles.spread}>
          <div className={styles.leaf}>{left}</div>
          <div className={styles.leaf}>
            {right}
          </div>
        </div>
        {(footer || returnHref || handle) && <footer className={styles.footer}>
          {footer}{handle}
          {returnHref && <Link href={returnHref} className={styles.returnTab} onNavigate={(event) => {
            event.preventDefault()
            if (closing) return
            if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
              router.push(returnHref)
              return
            }
            setClosing(true)
            window.setTimeout(() => router.push(returnHref), 300)
          }}>Guardar ficha</Link>}
        </footer>}
      </article>
    </div>
  </div>
}
