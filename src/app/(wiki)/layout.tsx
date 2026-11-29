import type { ReactNode } from 'react'
import { SemanticIndexProvider } from '@/components/search/semantic-index-provider'
import { SoundtrackProvider } from '@/components/soundtrack/soundtrack-provider'
import { CommandPaletteProvider } from '@/components/wiki/command-palette-provider'
import { WikiShell } from '@/components/wiki/wiki-shell'
import { getCurrentWorld } from '@/services/worlds/getCurrentWorld'

export default async function WikiLayout({ children }: { children: ReactNode }) {
  const world = await getCurrentWorld()
  return (
    <CommandPaletteProvider>
      <SoundtrackProvider>
        <SemanticIndexProvider key={world.id} worldId={world.id}>
          <WikiShell worldId={world.id} worldName={world.name} entityTypes={world.entityTypes} preferences={world.preferences}>
            {children}
          </WikiShell>
        </SemanticIndexProvider>
      </SoundtrackProvider>
    </CommandPaletteProvider>
  )
}
