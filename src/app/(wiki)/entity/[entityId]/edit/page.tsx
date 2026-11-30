import { EntityEditScreen } from '@/components/entities/entity-edit-screen'

export default async function EditEntityPage(props: PageProps<'/entity/[entityId]/edit'>) {
  const { entityId } = await props.params
  return <EntityEditScreen entityId={entityId} />
}
