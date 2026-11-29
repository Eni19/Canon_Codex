import { EntityReadScreen } from '@/components/entities/entity-read-screen'
import { EntityEditScreen } from '@/components/entities/entity-edit-screen'
import { notFound } from 'next/navigation'
import { Breadcrumbs } from '@/components/wiki/breadcrumbs'
import { EntityCatalog } from '@/components/entities/entity-catalog'
import { EntityTypeIcon } from '@/components/entities/entity-type-icon'
import { PageContainer } from '@/components/wiki/page-container'
import { getWorldRepository } from '@/repositories'
import { getCurrentWorld } from '@/services/worlds/getCurrentWorld'

export default async function EntityTypeListingPage(props: PageProps<'/[entityType]'>) {
  const { entityType: entityTypeId } = await props.params
  const world = await getCurrentWorld()
  const entityType = world.entityTypes.find((type) => type.id === entityTypeId)
  if (!entityType) notFound()

  const repo = getWorldRepository()
  const entities = await repo.listEntities(world.id, { type: entityType.id })
  const relatedEntities = entityType.id === 'character'
    ? (await Promise.all([
        repo.listEntities(world.id, { type: 'organization' }),
        repo.listEntities(world.id, { type: 'location' }),
      ])).flat()
    : []
  const { record, mode } = entityType.id === 'species' ? await props.searchParams : {}
  const selected = typeof record === 'string' ? entities.find(entity => entity.id === record) : undefined
  if (record !== undefined && !selected) notFound()
  const editing = mode === 'edit'
  const sheet = selected && (editing
    ? <EntityEditScreen key={selected.id} entityId={selected.id} speciesSheet />
    : <EntityReadScreen entityId={selected.id} speciesSheet />)
  const breadcrumbs = <Breadcrumbs items={[{ label: world.name, href: '/codex' }, { label: entityType.pluralLabel }]} />

  if (['character', 'organization', 'evidence', 'artifact', 'species'].includes(entityType.id)) return <EntityCatalog entities={entities} relatedEntities={relatedEntities}
    entityType={entityType} breadcrumbs={breadcrumbs} activeId={selected?.id} sheet={sheet} editing={editing} />

  return (
    <PageContainer className="max-w-6xl">
      {breadcrumbs}

      <header className="mt-4 flex items-end justify-between gap-4 border-b border-border pb-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center bg-primary text-primary-foreground [clip-path:polygon(0_0,78%_0,100%_22%,100%_100%,0_100%)]">
            <EntityTypeIcon name={entityType.icon} className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="font-mono text-[0.58rem] tracking-[0.18em] text-primary uppercase">Catálogo do arquivo</p>
            <h1 className="truncate font-serif text-3xl font-medium">{entityType.pluralLabel}</h1>
          </div>
        </div>
      </header>

      <EntityCatalog entities={entities} relatedEntities={relatedEntities} entityType={entityType} />
    </PageContainer>
  )
}
