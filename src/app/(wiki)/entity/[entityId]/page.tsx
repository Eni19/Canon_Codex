import { EntityReadScreen } from '@/components/entities/entity-read-screen'

export default async function EntityReadPage(props: PageProps<'/entity/[entityId]'>) {
  const { entityId } = await props.params

  return <EntityReadScreen entityId={entityId} desk />
}
