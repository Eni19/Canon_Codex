import { Breadcrumbs } from '@/components/wiki/breadcrumbs'
import { getWorldRepository } from '@/repositories'
import { getCurrentWorld } from '@/services/worlds/getCurrentWorld'
import type { ReactNode } from 'react'
import { EntityCatalog } from './entity-catalog'

export async function SpeciesDesk({ children, recordId, editing }: {
  children: ReactNode
  recordId?: string
  editing?: boolean
}) {
  const world = await getCurrentWorld()
  const entityType = world.entityTypes.find(type => type.id === 'species')
  if (!entityType) return children
  const entities = await getWorldRepository().listEntities(world.id, { type: 'species' })
  return <EntityCatalog interactive entities={entities} relatedEntities={[]} entityType={entityType}
    standalone creating={!recordId} editing={editing} activeId={recordId} sheet={children}
    breadcrumbs={<Breadcrumbs items={[
      { label: world.name, href: '/codex' }, { label: entityType.pluralLabel, href: '/species' },
    ]} />} />
}
