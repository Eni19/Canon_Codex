import { SemanticSearch } from '@/components/search/semantic-search'
import { Breadcrumbs } from '@/components/wiki/breadcrumbs'
import { PageContainer } from '@/components/wiki/page-container'
import { getCurrentWorld } from '@/services/worlds/getCurrentWorld'

export default async function SemanticSearchPage() {
  const world = await getCurrentWorld()
  const types = world.entityTypes.map(({ id, label }) => ({ id, label }))

  return (
    <PageContainer className="max-w-3xl">
      <Breadcrumbs items={[{ label: world.name, href: '/codex' }, { label: 'Pesquisa semântica' }]} />
      <h1 className="mt-3 font-serif text-3xl font-medium">Pesquisa semântica</h1>
      <p className="mt-2 text-sm text-muted-foreground">Encontre trechos por assunto, mesmo quando o registro usa palavras diferentes.</p>
      <SemanticSearch key={world.id} worldId={world.id} types={types} />
    </PageContainer>
  )
}
