import Image from 'next/image'
import Link from 'next/link'
import { Dna, Pencil } from 'lucide-react'
import { BacklinksPanel } from '@/components/entities/backlinks-panel'
import { ContentRenderer } from '@/components/editor/content-renderer'
import { PropertyDisplayList } from '@/components/entities/property-display-list'
import { RelationsPanel } from '@/components/entities/relations-panel'
import { Button } from '@/components/ui/button'
import { Breadcrumbs } from '@/components/wiki/breadcrumbs'
import type { EntityPageProps } from '@/components/entities/entity-page'
import type { PropertyDefinition } from '@/domain/entities/entityType'
import { assetVariantUrl } from '@/lib/assetUrl'
import { SpeciesNotebook } from './species-notebook'
import notebookStyles from './species-notebook.module.css'
import styles from './species-field-guide-page.module.css'

const FACT_KEYS = ['classification', 'originLocation', 'habitats', 'languages', 'traits', 'lifespan', 'population', 'relatedSpecies', 'relatedOrganizations']

function hasValue(value: unknown) {
  return Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && value !== ''
}

function selectProperties(properties: PropertyDefinition[], keys: string[], values: Record<string, unknown>) {
  return keys.flatMap((key) => {
    const property = properties.find((candidate) => candidate.key === key)
    return property && hasValue(values[key]) ? [property] : []
  })
}

function hasNotes(body: unknown): boolean {
  if (!body || typeof body !== 'object') return false
  const node = body as { type?: string; text?: string; content?: unknown[] }
  return Boolean((typeof node.text === 'string' && node.text.trim()) || (node.type && !['doc', 'paragraph', 'text', 'hardBreak'].includes(node.type)) ||
    (Array.isArray(node.content) && node.content.some(hasNotes)))
}

function prose(value: unknown) {
  return typeof value === 'string' ? value : ''
}

export function SpeciesFieldGuidePage({ entity, entityType, worldName, content, entityTitleById, backlinks, relationTargetOptions, calendar, embedded, speciesEditHref }: EntityPageProps & { embedded?: boolean; speciesEditHref?: string }) {
  const recordKind = prose(entity.properties.recordKind) || 'Espécie'
  const illustration = recordKind === 'Povo / Cultura' ? 'Emblema ou artefato cultural' : 'Ilustração de observação'
  const facts = selectProperties(entityType.properties, FACT_KEYS, entity.properties)
  const socialStructure = prose(entity.properties.socialStructure)
  const customs = prose(entity.properties.customs)

  const identification = <div className={styles.entry}>
      <p className={notebookStyles.kicker}>{recordKind}</p>
      {embedded ? <h2 className={styles.recordName}>{entity.title}</h2> : <h1>{entity.title}</h1>}
      {entity.aliases.length > 0 && <p className={styles.aliases}>{entity.aliases.join(' · ')}</p>}
      <figure className={entity.coverAssetId ? styles.imageArea : undefined}>
        {entity.coverAssetId
          ? <Image src={assetVariantUrl(entity.coverAssetId, 'original')} alt={`${illustration} · ${entity.title}`} fill
            sizes="(min-width: 800px) 40vw, 90vw" className={styles.image} unoptimized />
          : <div className={styles.noImage}><Dna aria-hidden="true" /><span className={styles.stamp}>Sem ilustração</span></div>}
      </figure>
      {entity.status && <p>Status · {entity.status}</p>}
      {facts.length > 0 && <section><h2>Identificação</h2>
        <PropertyDisplayList properties={facts} values={entity.properties} entityTitleById={entityTitleById} calendar={calendar} columns={2} />
      </section>}
      {entity.tags.length > 0 && <ul className={styles.tags} aria-label="Tags">
        {entity.tags.map(tag => <li key={tag}>{tag}</li>)}
      </ul>}
    </div>
  const notes = <div className={styles.reading}>
      <p className={notebookStyles.kicker}>Anotações de campo</p>
      {content.pages.map(page => <section key={page.id}>
        <h2>{page.title}</h2>
        {hasNotes(page.body) ? <ContentRenderer content={{ ...content, pages: [page] }} /> : <p className={styles.emptyNotes}>
          Sem anotações ainda. {page.id === content.pages[0]?.id && <Link
            href={speciesEditHref ?? `/entity/${entity.id}/edit`}>
            Escrever
          </Link>}
        </p>}
      </section>)}
      {socialStructure && <section><h2>Estrutura social</h2><p className={styles.prose}>{socialStructure}</p></section>}
      {customs && <section><h2>Costumes e tradições</h2><p className={styles.prose}>{customs}</p></section>}
      <section><h2>Relações</h2>
        <RelationsPanel entityId={entity.id} relations={entity.relations} entityTitleById={entityTitleById} targetOptions={relationTargetOptions} />
      </section>
      <section><h2>Referências cruzadas</h2><BacklinksPanel backlinks={backlinks} /></section>
    </div>

  if (embedded) return <>{identification}{notes}</>
  return <SpeciesNotebook label={entity.title} returnHref={`/${entityType.id}`}
    header={<>
      <Breadcrumbs items={[{ label: worldName, href: '/codex' }, { label: entityType.pluralLabel, href: `/${entityType.id}` }, { label: entity.title }]} />
      <Button asChild variant="outline" size="sm"><Link replace href={`/entity/${entity.id}/edit`}><Pencil className="size-4" />Editar</Link></Button>
    </>}
    left={identification} right={notes}
  />
}
