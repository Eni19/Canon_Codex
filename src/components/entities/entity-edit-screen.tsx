import Link from 'next/link'
import { BacklinksPanel } from './backlinks-panel'
import { notFound } from 'next/navigation'
import { deleteEntityAction, updateEntityAction, updateSpeciesSheetAction } from '@/app/actions/entities'
import { EntityEditor } from '@/components/entities/entity-editor/entity-editor'
import { getWorldRepository } from '@/repositories'
import { getEntityEditorData } from '@/services/entities/getEntityEditorData'
import { SpeciesDesk } from './species-desk'
import { getCurrentWorld } from '@/services/worlds/getCurrentWorld'
import { usesCharacterAlbum, usesInteractiveCatalog } from '@/domain/worlds/worldPreferences'

export async function EntityEditScreen({ entityId, speciesSheet }: { entityId: string; speciesSheet?: boolean }) {
  const world = await getCurrentWorld()
  const repo = getWorldRepository()
  const entity = await repo.getEntity(world.id, entityId)
  if (!entity) notFound()
  const entityType = world.entityTypes.find((type) => type.id === entity.type)
  if (!entityType) notFound()
  // Catálogo interativo (opcional): espécies editadas sobre a mapoteca, e prévias 3D no editor.
  const interactive = usesInteractiveCatalog(world.preferences, entityType.id)
  const speciesDesk = interactive && entity.type === 'species'

  const [data, references] = await Promise.all([
    getEntityEditorData(world, entityType, entity),
    speciesDesk ? Promise.all([
      repo.getBacklinks(world.id, entity.id),
      Promise.all(entity.relations.map(async relation => ({
        relation,
        title: (await repo.getEntity(world.id, relation.targetId))?.title,
      }))),
    ]) : undefined,
  ])
  const editor = (
    <EntityEditor
      mode="edit"
      entityType={entityType}
      entity={entity}
      worldName={world.name}
      worldId={world.id}
      calendar={world.calendar}
      campaignToday={world.campaignToday}
      hasOriginEvent={Boolean(world.originEventId)}
      data={data}
      fieldReferences={references && <>
        <section aria-label="Relações">
          <h2 className="font-serif text-xl">Relações</h2>
          {references[1].length ? <ul>
            {references[1].map(({ relation, title }) =>
              <li key={relation.id}><Link href={`/entity/${relation.targetId}`} className="underline">
                {title ?? 'Registro indisponível'}
              </Link> · {relation.label ?? relation.type}</li>)}
          </ul> : <p>Nenhuma relação ainda.</p>}
        </section>
        <section aria-label="Referências cruzadas">
          <h2 className="font-serif text-xl">Referências cruzadas</h2>
          <BacklinksPanel backlinks={references[0]} />
        </section>
      </>}
      embedded={speciesDesk}
      interactive={interactive}
      album={usesCharacterAlbum(world.preferences, entityType.id)}
      action={(speciesSheet ? updateSpeciesSheetAction : updateEntityAction).bind(null, entity.id)}
      deleteAction={deleteEntityAction.bind(null, entity.id, entityType.id, world.id)}
    />
  )
  return speciesDesk && !speciesSheet ? <SpeciesDesk recordId={entity.id} editing>{editor}</SpeciesDesk> : editor
}
