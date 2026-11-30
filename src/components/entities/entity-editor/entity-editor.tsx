'use client'

import Link from 'next/link'
import { createPortal } from 'react-dom'
import { NotebookDeskStage } from '@/components/codex-notebook/notebook-desk-background'
import { ObjectEditorPreview } from './object-editor-preview'
import { EvidenceEditorPreview } from './evidence-editor-preview'
import { OrganizationArchivePreview } from './organization-archive-preview'
import { hand } from '@/components/codex-notebook/notebook-fonts'
import albumStyles from '../entity-card.module.css'
import catalogStyles from '../entity-catalog.module.css'
import organizationStyles from './organization-archive-editor.module.css'
import { useContext, useEffect, useLayoutEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from 'react'
import { animate, stagger } from 'animejs'
import { AtSign, CircleAlert, Crop, Loader2, Shield, Tag } from 'lucide-react'
import type { EntityFormState } from '@/app/actions/entities'
import { ArtifactDetailsEditor } from '@/components/entities/artifact-details-editor'
import { CharacterThemePicker } from '@/components/entities/character-theme-picker'
import { ConceptBlocksEditor } from '@/components/entities/concept-blocks-editor'
import { DeleteEntityButton } from '@/components/entities/delete-entity-button'
import { EvidenceFindingsEditor } from '@/components/entities/evidence-findings-editor'
import { LocationPointsEditor } from '@/components/entities/location-points-editor'
import { OrganizationGroupsEditor } from '@/components/entities/organization-groups-editor'
import { PropertyField } from '@/components/entities/property-field'
import { ReferenceSelectionProvider } from '@/components/entities/reference-selection-context'
import { SPECIES_DIRTY_CHECK, SpeciesSheetActions, SpeciesSheetTitle } from '../species-field-sheet'
import speciesStyles from '../species-catalog.module.css'
import { ImageField } from '@/components/entities/entity-editor/image-field'
import { CoverFramingStudio, type FramingPreviewSnapshot } from '@/components/entities/entity-editor/cover-framing-studio'
import { CharacterFramingPreview, CreatureFramingPreview } from '@/components/entities/entity-editor/framing-previews'
import { ContentEditor } from '@/components/editor/content-editor'
import { Breadcrumbs } from '@/components/wiki/breadcrumbs'
import { Button } from '@/components/ui/button'
import { CardPickerPaperClass } from '@/components/ui/card-picker'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ArtifactDetailsSchema } from '@/domain/entities/artifactDetail'
import type { CharacterTheme } from '@/domain/entities/characterTheme'
import { ConceptBlocksSchema } from '@/domain/entities/conceptBlock'
import { defaultCoverFraming, isDefaultCoverFraming, readCoverFraming } from '@/domain/entities/coverFraming'
import { emptyContentDocument, CONTENT_SCHEMA_VERSION } from '@/domain/content/contentDocument'
import type { Entity } from '@/domain/entities/entity'
import { contentRules, coverLabel, supportsAliases, supportsCover, supportsCoverFraming, supportsStatus, supportsSymbol, supportsTheme, themeLabel } from '@/domain/entities/entityFormRules'
import type { EntityTypeDefinition, PropertyDefinition } from '@/domain/entities/entityType'
import { EvidenceFindingsSchema } from '@/domain/entities/evidenceFinding'
import { LocationPointsSchema } from '@/domain/entities/locationPoint'
import { OrganizationGroupsSchema } from '@/domain/entities/organizationGroup'
import type { Calendar } from '@/domain/worlds/calendar'
import type { CalendarExactDate } from '@/domain/worlds/calendar-exact-date'
import type { EntityEditorData } from '@/services/entities/getEntityEditorData'
import { cn } from '@/lib/utils'

const FORM_ID = 'entity-form'

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Long prose fields get the full main column; everything else goes into the two-column sheet. */
const isLongField = (property: PropertyDefinition) => property.kind === 'textarea'
const isWideField = (property: PropertyDefinition) => property.kind === 'referenceList' || property.kind === 'date'

export interface EntityEditorProps {
  embedded?: boolean
  fieldReferences?: ReactNode
  mode: 'create' | 'edit'
  entityType: EntityTypeDefinition
  entity?: Entity
  worldName: string
  worldId: string
  calendar: Calendar
  campaignToday?: CalendarExactDate | null
  initialEventDate?: CalendarExactDate
  initialTitle?: string
  hasOriginEvent: boolean
  data: EntityEditorData
  action: (formData: FormData) => Promise<EntityFormState>
  deleteAction?: () => Promise<void>
  /** Configurações do Codex: o personagem é criado e editado nas folhas do álbum (opcional). */
  album?: boolean
  /**
   * Configurações do Codex: organizações, evidências e objetos editados ao lado da prévia 3D
   * (catálogo interativo, opcional).
   */
  interactive?: boolean
}

/**
 * The single entity form, for creating and editing alike. Layout: the record's words on the left
 * (name, sheet, long texts, content), its visual identity on a sticky right rail (images, color,
 * status). The chosen color re-tints the whole form live.
 */
export function EntityEditor({ mode, entityType, entity, worldName, worldId, calendar, campaignToday, initialEventDate, initialTitle, hasOriginEvent, data, action, deleteAction, embedded, fieldReferences, album = false, interactive = false }: EntityEditorProps) {
  const sheetActions = useContext(SpeciesSheetActions)
  const reportSheetTitle = useContext(SpeciesSheetTitle)
  const formRef = useRef<HTMLFormElement>(null)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [dirty, setDirty] = useState(false)
  const [theme, setTheme] = useState<CharacterTheme>(entity?.theme ?? 'amber')
  const characterAlbum = album && entityType.id === 'character' && supportsCover(entityType)
  const organizationArchive = interactive && entityType.id === 'organization'
  const evidenceWall = interactive && entityType.id === 'evidence'
  const objectBench = interactive && entityType.id === 'artifact'
  const splitEditor = organizationArchive || evidenceWall || objectBench
  const deskEditor = characterAlbum || splitEditor
  const [draftTitle, setDraftTitle] = useState(entity?.title ?? initialTitle ?? '')
  const [organizationKind, setOrganizationKind] = useState(
    typeof entity?.properties.organizationType === 'string' ? entity.properties.organizationType : '',
  )
  const [objectFigure, setObjectFigure] = useState(
    typeof entity?.properties.artifactType === 'string' ? entity.properties.artifactType : '',
  )
  const [objectDimensions, setObjectDimensions] = useState(
    typeof entity?.properties.dimensions === 'string' ? entity.properties.dimensions : '',
  )
  const [uploadingSeal, setUploadingSeal] = useState(false)
  const [coverId, setCoverId] = useState<string | undefined>(entity?.coverAssetId)
  const typeFraming = defaultCoverFraming(entityType)
  const [framing, setFraming] = useState(() => readCoverFraming(entity?.properties.coverFraming, typeFraming))
  const [studio, setStudio] = useState<FramingPreviewSnapshot | null>(null)
  const framingButtonRef = useRef<HTMLButtonElement>(null)

  const values = entity?.properties ?? {}
  const shortFields = entityType.properties.filter((property) => !isLongField(property))
  const longFields = entityType.properties.filter(isLongField)
  const content = contentRules(entityType)
  const themed = supportsTheme(entityType)
  const cancelHref = embedded && entity ? `/species?record=${encodeURIComponent(entity.id)}` : entity ? `/entity/${entity.id}` : `/${entityType.id}`
  const errorRef = useRef<HTMLParagraphElement>(null)

  // One choreographed entrance: the header stays put; the form's blocks rise in, in reading order.
  // Layout effect = runs before paint, so blocks never flash visible and then jump back.
  useLayoutEffect(() => {
    const blocks = Array.from(formRef.current?.querySelectorAll<HTMLElement>('[data-reveal]') ?? [])
    if (blocks.length === 0 || prefersReducedMotion()) return
    blocks.sort((a, b) => Number(a.dataset.reveal) - Number(b.dataset.reveal))
    for (const block of blocks) { block.style.opacity = '0'; block.style.transform = 'translateY(18px)' }
    const animation = animate(blocks, {
      opacity: { from: 0, to: 1, duration: 420, ease: 'outQuad' },
      translateY: { from: 18, to: 0, duration: 720, ease: 'outExpo' },
      delay: stagger(55),
      // Leave no inline transform behind: it would trap fixed-position descendants.
      onComplete: () => blocks.forEach((block) => { block.style.removeProperty('transform'); block.style.removeProperty('opacity') }),
    })
    return () => { animation.revert() }
  }, [])

  useEffect(() => {
    const form = formRef.current
    if (!error || !form) return
    // Inline messages are in reading order, even when the server validated fields in another order.
    const message = form.querySelector<HTMLElement>('[data-field-error]')
    let target = message ?? errorRef.current
    if (message) {
      const field = form.elements.namedItem(message.dataset.fieldError!)
      if (field instanceof RadioNodeList) {
        const radios = Array.from(field)
        const radio = radios.find(node => node instanceof HTMLInputElement && node.checked) ?? radios[0]
        if (radio instanceof HTMLElement) target = radio
      } else if (field instanceof HTMLInputElement && field.type === 'hidden') {
        // Composite editors submit JSON through a hidden input. Focus their visible editor.
        const editor = field.parentElement
        target = editor?.querySelector<HTMLElement>('input:not([type=hidden], [type=file], :disabled), textarea:not(:disabled), [contenteditable=true], select:not(:disabled)')
          ?? editor?.querySelector<HTMLElement>('button:not(:disabled)') ?? message
      } else if (field instanceof HTMLElement) {
        target = field
      }
    }
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'center', behavior: 'instant' })
  }, [error, fieldErrors])

  // Ctrl/Cmd+S saves from anywhere in the form, as in any editor.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (document.querySelector('dialog[open]')) return
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        formRef.current?.requestSubmit()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    const form = formRef.current
    if (!embedded || !form) return
    const snapshot = () => JSON.stringify(Array.from(new FormData(form).entries()))
    const initial = snapshot()
    const check = (event: Event) => {
      if (snapshot() !== initial) event.preventDefault()
    }
    form.addEventListener(SPECIES_DIRTY_CHECK, check)
    return () => form.removeEventListener(SPECIES_DIRTY_CHECK, check)
  }, [embedded])

  // Closing the tab with unsaved changes asks first.
  useEffect(() => {
    if (!dirty || pending) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty, pending])

  // The preview shows what the page would show now, including unsaved edits in the form.
  function openFramingStudio() {
    if (!formRef.current) return
    const form = new FormData(formRef.current)
    const text = (key: string) => String(form.get(key) ?? '').trim()
    const properties: Record<string, unknown> = {}
    for (const property of entityType.properties) properties[property.key] = form.get(property.key) ?? undefined
    let content = emptyContentDocument()
    try {
      const pages: unknown = JSON.parse(text('content') || 'null')
      if (Array.isArray(pages) && pages.length > 0) content = { format: 'tiptap-json', schemaVersion: CONTENT_SCHEMA_VERSION, pages }
    } catch { /* keep the empty document */ }
    setStudio({ title: text('title') || 'Sem nome', status: text('status'), tags: text('tags').split(',').map((tag) => tag.trim()).filter(Boolean), aliases: text('aliases').split(',').map((alias) => alias.trim()).filter(Boolean), properties, content })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // Not `<form action>`: React resets uncontrolled fields after a form action, which would wipe
    // everything typed when the server answers with a validation error.
    event.preventDefault()
    if (pending || uploadingSeal) return
    const formData = new FormData(event.currentTarget)
    setError(null)
    setFieldErrors({})
    startTransition(async () => {
      const result = await action(formData)
      if (result?.error) setError(result.error)
      setFieldErrors(result?.fieldErrors ?? {})
    })
  }

  const titleField = <>
    <label className="group/title relative block">
      <span className="mb-2 flex items-baseline gap-2 text-sm font-medium">
        Nome
        <span aria-hidden="true" className="font-normal text-muted-foreground">(obrigatório)</span>
      </span>
      <input
        name="title"
        aria-required="true"
        aria-invalid={Boolean(fieldErrors.title)}
        aria-describedby={fieldErrors.title ? "entity-error-title" : undefined}
        autoFocus={mode === 'create'}
        defaultValue={entity?.title ?? initialTitle}
        onChange={splitEditor || embedded ? (event) => {
          if (splitEditor) setDraftTitle(event.target.value)
          if (embedded) reportSheetTitle(event.target.value)
        } : undefined}
        placeholder="Dê um nome a este registro"
        autoComplete="off"
        className={characterAlbum
          ? albumStyles.albumNameInput
          : 'w-full bg-transparent pb-2 font-serif text-2xl font-medium tracking-tight outline-none placeholder:text-muted-foreground/45 sm:text-4xl'}
      />
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-px bg-border"/>
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 bg-primary transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] group-focus-within/title:scale-x-100"/>
    </label>
    <FieldError name="title" message={fieldErrors.title}/>
  </>

  const coverFields = <>
    {supportsCover(entityType) && <ImageField
      name="coverAssetId"
      label={organizationArchive ? 'Selo ou símbolo' : coverLabel(entityType)}
      onUploadingChange={splitEditor || embedded ? setUploadingSeal : undefined}
      placeholderIcon={organizationArchive ? <Shield className="size-8" aria-hidden /> : undefined}
      hint={entityType.id === 'tale' ? 'Única imagem do conto; também aparece no cartão de prévia.' : undefined}
      initialAssetId={entity?.coverAssetId}
      onChange={(id) => { setCoverId(id ?? undefined); setFraming(typeFraming); setDirty(true) }}
      aspect={entityType.id === 'tale' ? 'aspect-3/4' : characterAlbum ? 'aspect-square' : splitEditor ? 'aspect-[2/1] max-h-28' : embedded ? 'aspect-[2/1] max-h-48' : 'aspect-4/3'}
      contain={deskEditor || embedded}
      paperStamp={embedded}
      albumCaption={characterAlbum ? titleField : undefined}
    />}
    <FieldError name="coverAssetId" message={fieldErrors.coverAssetId}/>
    {supportsCoverFraming(entityType) && <div className={cn('flex flex-wrap items-center justify-between gap-2', !characterAlbum && '-mt-5')}>
      <input type="hidden" name="coverFraming" value={JSON.stringify(framing)}/>
      <Button ref={framingButtonRef} type="button" variant="outline" size="sm" disabled={!coverId} onClick={openFramingStudio} title={coverId ? undefined : 'Escolha uma imagem primeiro'}>
        <Crop/>Ajustar enquadramento
      </Button>
      <span className="text-xs text-muted-foreground">{isDefaultCoverFraming(framing, typeFraming) ? 'Padrão' : 'Personalizado'}</span>
    </div>}
    <FieldError name="coverFraming" message={fieldErrors.coverFraming}/>
  </>

  const visualFields = (
    <aside aria-label="Identidade visual" data-reveal={deskEditor ? undefined : 1}
      className={cn('flex min-w-0 flex-col', characterAlbum ? 'mt-6 gap-6' : splitEditor || embedded ? 'mt-4 gap-4' : 'gap-8 xl:sticky xl:top-24')}>
      {!characterAlbum && coverFields}
      {supportsSymbol(entityType) && <ImageField
        name="symbolAssetId"
        label="Selo ou símbolo"
        hint="Imagem simples, de preferência PNG com fundo transparente."
        initialAssetId={typeof values.symbolAssetId === 'string' ? values.symbolAssetId : undefined}
        onChange={() => setDirty(true)}
        aspect="aspect-[2/1]"
        contain
      />}
      <FieldError name="symbolAssetId" message={fieldErrors.symbolAssetId}/>
      {themed && <CharacterThemePicker value={theme} label={themeLabel(entityType)} onChange={(next) => { setTheme(next); setDirty(true) }}/>}
      <FieldError name="theme" message={fieldErrors.theme}/>
      {supportsStatus(entityType) && <div className="flex flex-col gap-1.5">
        <Label htmlFor="status">Status</Label>
        <Input id="status" name="status" defaultValue={entity?.status ?? ''} placeholder="Ex.: rascunho, canônico"/>
      </div>}
    </aside>
  )

  const formActions = (
  <div className={cn("ml-auto flex max-w-full flex-wrap items-center justify-end gap-2", embedded && speciesStyles.editorActions)}>
    <span className={cn('mr-2 text-xs text-muted-foreground', !splitEditor && !embedded && 'hidden lg:inline')}>
      <kbd className="rounded border border-border px-1 py-0.5 font-sans text-[0.7rem]">Ctrl</kbd> <kbd className="rounded border border-border px-1 py-0.5 font-sans text-[0.7rem]">S</kbd> para salvar
    </span>
    {deleteAction && entity && <DeleteEntityButton action={deleteAction} label={entity.title}/>}
    <Button asChild variant="ghost">
      <Link href={cancelHref} replace onClick={(event) => { if (!embedded && dirty && !window.confirm('Descartar as alterações não salvas?')) event.preventDefault() }}>Cancelar</Link>
    </Button>
    <Button type="submit" form={FORM_ID} disabled={pending || uploadingSeal} className="transition-[background-color,transform] active:scale-[0.97] lg:min-w-32">
      {pending ? <><Loader2 className="animate-spin"/>Salvando…</> : mode === 'create' ? 'Criar registro' : 'Salvar alterações'}
    </Button>
  </div>
  )

  const identificationFields = shortFields.map(property => <div key={property.key}
    className={cn('min-w-0', !embedded && isWideField(property) && 'sm:col-span-2')}>
    <PropertyField property={property}
      defaultValue={mode === 'create' && entityType.id === 'event' && property.key === 'eventDate' && initialEventDate ? { start: initialEventDate } : values[property.key]}
      referenceOptions={data.referenceOptionsByKey[property.key]} calendar={calendar} campaignToday={campaignToday} />
    <FieldError name={property.key} message={fieldErrors[property.key]} />
  </div>)

  const contentSection = <EditorSection title={embedded ? 'Anotações de campo' : content.label} reveal={5}>
    <ContentEditor content={data.content} theme={themed ? theme : entity?.theme} maxPages={content.maxPages} pageNoun={content.pageNoun}/>
    <FieldError name="content" message={fieldErrors.content}/>
  </EditorSection>

  const editorForm = (
    <form data-species-form={embedded || undefined} id={FORM_ID} ref={formRef} onSubmit={handleSubmit} onInput={(event) => {
      setDirty(true)
      if (organizationArchive && event.target instanceof HTMLSelectElement && event.target.name === 'organizationType') {
        setOrganizationKind(event.target.value)
      }
      if (objectBench && (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement)) {
        if (event.target.name === 'artifactType') setObjectFigure(event.target.value)
        if (event.target.name === 'dimensions') setObjectDimensions(event.target.value)
      }
    }} className={embedded ? undefined : characterAlbum
      ? 'min-h-0 min-w-0 self-stretch'
      : splitEditor ? organizationStyles.form
      : 'mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] items-start gap-y-10 px-4 pt-6 pb-24 xl:grid-cols-[minmax(0,1fr)_19rem] xl:gap-x-14 xl:px-8 xl:pt-10'}>
      <input type="hidden" name="type" value={entityType.id}/>
      <input type="hidden" name="worldId" value={worldId}/>

      <div className={characterAlbum ? albumStyles.albumEditorPages : 'flex min-w-0 flex-col gap-8 sm:gap-10'}>
        <section aria-label="Identificação" data-reveal={0} className={characterAlbum ? albumStyles.albumEditorIdentity : undefined}>
          {error && <p ref={errorRef} tabIndex={-1} role="alert" className="mb-6 flex items-start gap-2 rounded-md bg-destructive/10 px-3 py-2.5 text-sm text-destructive"><CircleAlert className="mt-0.5 size-4 shrink-0"/>{error}</p>}
          {characterAlbum ? <div className={cn('grid gap-3', albumStyles.albumEditorCover)}>{coverFields}</div> : titleField}
          <div className={cn('mt-4 grid gap-3', supportsAliases(entityType) && 'sm:grid-cols-2')}>
            {supportsAliases(entityType) && <InlineField icon={<AtSign/>} name="aliases" label="Apelidos" placeholder={embedded ? 'Outros nomes' : 'Outros nomes, separados por vírgula'} defaultValue={entity?.aliases.join(', ')}/>}
            <InlineField icon={<Tag/>} name="tags" label="Tags" placeholder={embedded ? 'Tags' : 'Tags, separadas por vírgula'} defaultValue={entity?.tags.join(', ')}/>
          </div>
          {(deskEditor || embedded) && visualFields}
          {embedded && shortFields.length > 0 && <EditorSection title="Identificação" reveal={2}>
            <div className="grid gap-3">
              {identificationFields}
            </div>
          </EditorSection>}
        </section>

        <div className={cn('flex min-w-0 flex-col', characterAlbum ? albumStyles.albumEditorDetails : 'gap-8 sm:gap-10')}>
          {(!embedded && shortFields.length > 0 || (mode === 'create' && entityType.id === 'event')) && <EditorSection title="Ficha" reveal={2}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
              {identificationFields}
            </div>
            {mode === 'create' && entityType.id === 'event' && <label className="mt-5 flex items-start gap-2.5 rounded-md bg-surface px-3 py-3 text-sm">
              <input type="checkbox" name="isOrigin" value="yes" disabled={hasOriginEvent} className="mt-0.5 accent-(--primary)"/>
              <span>Marcar como Evento de origem do calendário. A data informada será colocada no ano zero.{hasOriginEvent ? ' Já existe uma origem; substitua-a no calendário.' : ''}</span>
            </label>}
          </EditorSection>}

          {embedded && contentSection}
          {longFields.length > 0 && <EditorSection title="Detalhes" reveal={3}>
            <div className="flex flex-col gap-4 sm:gap-5">
              {longFields.map((property) => <div key={property.key} className="flex flex-col gap-1.5">
                <Label htmlFor={'property-' + property.key}>{property.label}</Label>
                <textarea
                  id={'property-' + property.key}
                  name={property.key}
                  defaultValue={typeof values[property.key] === 'string' ? values[property.key] as string : ''}
                  className="field-sizing-content min-h-28 w-full rounded-lg border border-input bg-input/30 px-3 py-2.5 text-sm leading-relaxed outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                />
              </div>)}
            </div>
          </EditorSection>}

          <StructuredEditor entityType={entityType} values={values} coverId={coverId} data={data}/>
          {['pointsOfInterest', 'evidenceFindings', 'organizationGroups', 'artifactDetails', 'conceptBlocks'].map((name) =>
            <FieldError key={name} name={name} message={fieldErrors[name]}/>,
          )}

          {!embedded && contentSection}
          {fieldReferences}
        </div>
      </div>

      {!deskEditor && !embedded && visualFields}
    </form>
  )

  return (
    <div data-sheet-editor={embedded || undefined} aria-busy={embedded ? pending || uploadingSeal : undefined} data-split-editor={splitEditor || undefined} data-character-theme={themed ? theme : undefined} className={splitEditor ? cn(catalogStyles.albumWorkspace, organizationStyles.shell, evidenceWall && organizationStyles.evidence, objectBench && organizationStyles.object) : characterAlbum ? albumStyles.albumEditorShell : 'min-h-full'}>
      {!embedded && <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 border-b border-border bg-background/90 px-4 py-2 backdrop-blur-sm lg:min-h-14 lg:gap-6 lg:px-8" style={splitEditor ? { background: "var(--archive-room)" } : undefined}>
        {!embedded && <div className="min-w-0 max-w-full overflow-x-auto"><Breadcrumbs items={[
          { label: worldName, href: '/codex' },
          { label: entityType.pluralLabel, href: `/${entityType.id}` },
          ...(entity ? [{ label: entity.title, href: `/entity/${entity.id}` }, { label: 'Editar' }] : [{ label: 'Novo registro' }]),
        ]}/></div>}
        {!deskEditor && formActions}
      </header>}

      <CardPickerPaperClass.Provider value={embedded ? speciesStyles.referencePaper : undefined}>
      <ReferenceSelectionProvider initial={data.initialSelections}>
        {characterAlbum ? (
          <NotebookDeskStage className={albumStyles.albumEditorDesk} backgroundClass={albumStyles.albumEditorBackground}
            overlayClass={albumStyles.albumEditorOverlay} fitOverlay={false}>
            <div className={cn(albumStyles.albumPaper, albumStyles.albumEditor, hand.variable)}>
              {editorForm}
              <footer className="border-t border-border pt-2">{formActions}</footer>
            </div>
          </NotebookDeskStage>
        ) : splitEditor ? (
          <div className={organizationStyles.desk}>
            {evidenceWall
              ? <EvidenceEditorPreview title={draftTitle.trim() || 'Nova evidência'} coverId={coverId} />
              : objectBench
                ? <ObjectEditorPreview title={draftTitle.trim() || 'Novo objeto'} figure={objectFigure}
                  dimensions={objectDimensions} coverId={coverId} />
                : <OrganizationArchivePreview title={draftTitle.trim() || 'Nova organização'} kind={organizationKind} coverId={coverId} />}
            <div className={cn(albumStyles.albumPaper, organizationStyles.dossier)}>
              {editorForm}
              <footer className={organizationStyles.footer}>{formActions}</footer>
            </div>
          </div>
        ) : editorForm}
      </ReferenceSelectionProvider>
      </CardPickerPaperClass.Provider>
      {embedded && sheetActions && createPortal(formActions, sheetActions)}

      {studio && coverId && <CoverFramingStudio
        initialFraming={framing}
        defaultFraming={typeFraming}
        theme={theme}
        renderPreview={(current) => {
          const Preview = entityType.id === 'creature' ? CreatureFramingPreview : CharacterFramingPreview
          return <Preview
            framing={current}
            coverAssetId={coverId}
            entityType={entityType}
            worldName={worldName}
            calendar={calendar}
            titleById={Object.fromEntries(Object.values(data.referenceOptionsByKey).flat().map((option) => [option.id, option.title]))}
            snapshot={studio}
            album={characterAlbum}
          />
        }}
        onApply={(next) => { setFraming(next); setDirty(true) }}
        onClose={() => { setStudio(null); framingButtonRef.current?.focus() }}
      />}
    </div>
  )
}

function FieldError({ name, message }: { name: string; message?: string }) {
  if (!message) return null
  return <p data-field-error={name} tabIndex={-1} id={'entity-error-' + name} className="mt-1 text-sm text-destructive">{message}</p>
}

function EditorSection({ title, children, reveal }: { title: string; children: ReactNode; reveal: number }) {
  return <section aria-labelledby={'entity-section-' + reveal} data-reveal={reveal} className="min-w-0 border-t border-border pt-4 sm:pt-5">
    <h2 id={'entity-section-' + reveal} className="mb-3 font-serif text-xl font-medium sm:mb-4">{title}</h2>
    {children}
  </section>
}

function InlineField({ icon, name, label, placeholder, defaultValue }: { icon: ReactNode; name: string; label: string; placeholder: string; defaultValue?: string }) {
  return <label className="flex h-9 items-center gap-2 rounded-md bg-muted/60 px-3 text-sm text-muted-foreground transition-colors focus-within:bg-muted focus-within:text-foreground [&_svg]:size-3.5 [&_svg]:shrink-0">
    {icon}
    <span className="sr-only">{label}</span>
    <input name={name} defaultValue={defaultValue} placeholder={placeholder} autoComplete="off" className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground"/>
  </label>
}

/** Type-specific editors (points on a map, findings, groups, details, blocks). */
function StructuredEditor({ entityType, values, coverId, data }: { entityType: EntityTypeDefinition; values: Record<string, unknown>; coverId?: string; data: EntityEditorData }) {
  let editor: ReactNode = null
  if (entityType.id === 'location') {
    const parsed = LocationPointsSchema.safeParse(values.pointsOfInterest)
    editor = <LocationPointsEditor coverAssetId={coverId} initialPoints={parsed.success ? parsed.data : []} targets={data.pointTargets}/>
  } else if (entityType.id === 'evidence') {
    const parsed = EvidenceFindingsSchema.safeParse(values.evidenceFindings)
    editor = <EvidenceFindingsEditor initialFindings={parsed.success ? parsed.data : []}/>
  } else if (entityType.id === 'organization') {
    const parsed = OrganizationGroupsSchema.safeParse(values.organizationGroups)
    editor = <OrganizationGroupsEditor initialGroups={parsed.success ? parsed.data : []} characters={data.referenceOptionsByKey.members ?? []}/>
  } else if (entityType.id === 'artifact') {
    const parsed = ArtifactDetailsSchema.safeParse(values.artifactDetails)
    editor = <ArtifactDetailsEditor coverAssetId={coverId} initialDetails={parsed.success ? parsed.data : []}/>
  } else if (entityType.id === 'concept') {
    const parsed = ConceptBlocksSchema.safeParse(values.conceptBlocks)
    editor = <ConceptBlocksEditor initialBlocks={parsed.success ? parsed.data : []}/>
  }
  if (!editor) return null
  return <section data-reveal={4}>{editor}</section>
}
