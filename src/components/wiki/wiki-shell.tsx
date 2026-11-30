'use client'

import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { CommandPalette } from '@/components/wiki/command-palette'
import { MobileNav } from '@/components/wiki/mobile-nav'
import { WikiSidebar } from '@/components/wiki/wiki-sidebar'
import { RecordRevealProvider } from '@/components/record-reveal/record-reveal'
import { CodexSettingsProvider } from '@/components/wiki/codex-settings-provider'
import type { EntityTypeDefinition } from '@/domain/entities/entityType'
import { usesInteractiveCatalog, type WorldPreferences } from '@/domain/worlds/worldPreferences'
import { cn } from '@/lib/utils'
import styles from './wiki-shell.module.css'

export function WikiShell({ children, worldId, worldName, entityTypes, preferences }: { children: ReactNode; worldId: string; worldName: string; entityTypes: EntityTypeDefinition[]; preferences: WorldPreferences }) {
  const pathname = usePathname()
  if (pathname === '/') return <>{children}</>
  const relationships = pathname === '/relationships'
  // Personagens no álbum (opcional nas Configurações) ocupam a altura da tela, como os canvas.
  const characterAlbum = preferences.characterAlbum && (pathname === '/character' || pathname === '/character/new')
  // Evidências e objetos só viram parede/bancada 3D com o catálogo interativo; no padrão, a grade rola.
  const visualCatalog = (pathname === '/evidence' || pathname === '/artifact') && usesInteractiveCatalog(preferences, pathname.slice(1))
  // The canvases and album use a viewport-height shell. The album can scroll inside it.
  const surface = relationships || pathname === '/codex' || visualCatalog || characterAlbum

  return <RecordRevealProvider><CodexSettingsProvider worldId={worldId} entityTypes={entityTypes} preferences={preferences}>
    <div data-relationship-shell={relationships || undefined} className={cn(styles.shell, surface ? 'flex h-dvh min-h-0 shrink-0 flex-col overflow-hidden md:flex-row' : 'flex h-full flex-1 flex-col md:flex-row')}>
      <WikiSidebar worldName={worldName} entityTypes={entityTypes} preferences={preferences}/>
      <MobileNav worldName={worldName} entityTypes={entityTypes} preferences={preferences}/>
      <main className={cn(styles.main, surface && !characterAlbum ? 'relative min-h-0 min-w-0 flex-1 overflow-hidden' : 'min-h-0 min-w-0 flex-1 overflow-y-auto')}>{children}</main>
    </div>
    <CommandPalette entityTypes={entityTypes}/>
  </CodexSettingsProvider></RecordRevealProvider>
}
