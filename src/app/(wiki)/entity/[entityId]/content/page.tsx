import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ContentRenderer } from '@/components/editor/content-renderer'
import { Button } from '@/components/ui/button'
import { Breadcrumbs } from '@/components/wiki/breadcrumbs'
import { PageContainer } from '@/components/wiki/page-container'
import { getWorldRepository } from '@/repositories'
import { getCurrentWorld } from '@/services/worlds/getCurrentWorld'

export default async function EntityContentPage({
  params,
  searchParams,
}: {
  params: Promise<{ entityId: string }>
  searchParams: Promise<{ page?: string | string[] }>
}) {
  const [{ entityId }, { page: pageId }, world] = await Promise.all([params, searchParams, getCurrentWorld()])
  const repo = getWorldRepository()
  const entity = await repo.getEntity(world.id, entityId)
  if (!entity) notFound()

  const href = `/entity/${encodeURIComponent(entity.id)}`
  const content = await repo.getContent(world.id, entity.id)
  const page = content.pages.find((item) => item.id === pageId)
  if (!page) redirect(href)

  return (
    <PageContainer className="max-w-3xl">
      <Breadcrumbs items={[{ label: world.name, href: '/codex' }, { label: entity.title, href }, { label: page.title }]} />
      <div className="my-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-serif text-3xl font-medium text-balance">{page.title}</h1>
        <Button variant="outline" asChild><Link href={href}>Abrir registro</Link></Button>
      </div>
      <ContentRenderer content={{ ...content, pages: [page] }} />
    </PageContainer>
  )
}
