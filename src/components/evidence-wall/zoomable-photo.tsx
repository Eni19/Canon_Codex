'use client'

import Image from 'next/image'
import { ZoomIn } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { cn } from 'cn'
import styles from './evidence-wall.module.css'

/**
 * Foto do painel de leitura da parede: recortada para caber no painel, com uma lupa (ao passar o
 * mouse ou focar) que abre a imagem inteira, sem recorte, por cima da página.
 */
export function ZoomablePhoto({ src, label, portrait = false }: { src: string; label: string; portrait?: boolean }) {
  return (
    <Dialog>
      <div className={cn(styles.panelPhoto, portrait && styles.panelPortrait)}>
        <Image src={src} alt="" fill sizes="480px" className={cn('object-cover', portrait && 'object-top')}/>
        <DialogTrigger asChild>
          <button type="button" className={styles.zoomTrigger} aria-label={`Ver a imagem inteira: ${label}`} title="Ver a imagem inteira">
            <span className={styles.zoomIcon}><ZoomIn/></span>
          </button>
        </DialogTrigger>
      </div>
      {/* Esc fecha só a imagem; sem parar aqui, a parede também fecharia o painel de leitura. */}
      <DialogContent className={cn(styles.zoomDialog, 'w-auto max-w-[calc(100vw-2rem)] gap-0 rounded-none bg-transparent p-0 shadow-none ring-0 sm:max-w-[calc(100vw-2rem)]')} overlayClassName="bg-black/85" onEscapeKeyDown={(event) => event.stopPropagation()}>
        <DialogTitle className="sr-only">{label}</DialogTitle>
        {/* eslint-disable-next-line @next/next/no-img-element -- tamanho natural, sem recorte nem otimização. */}
        <img src={src} alt={label} className={styles.zoomImage}/>
      </DialogContent>
    </Dialog>
  )
}
