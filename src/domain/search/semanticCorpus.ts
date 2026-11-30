import type { ContentDocument } from '@/domain/content/contentDocument'
import type { Entity } from '@/domain/entities/entity'
import type { EntityTypeDefinition } from '@/domain/entities/entityType'

export type SemanticSourceText = {
  source: 'content' | 'sheet' | 'identity'
  pageId: string | null
  label: string
  text: string
}

const textualKinds = new Set(['text', 'textarea', 'enum'])
// These built-in properties store player-hidden notes or control presentation.
const excludedFields = new Set([
  'evidence.contextualDescription',
  'creature.imagePresentation',
  'tale.openingLayout',
  'artifact.registrationNumber',
])

const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i

function sheetText(value: unknown): string {
  if (typeof value !== 'string') return ''
  const text = value.trim()
  if (uuid.test(text)) return ''

  if (text.startsWith('{') || text.startsWith('[')) {
    try {
      const structured: unknown = JSON.parse(text)
      if (structured !== null && typeof structured === 'object') return ''
    } catch {
      // A prose field can legitimately start with a bracket or brace.
    }
  }

  return text
}

export function extractSemanticSources(
  entity: Entity,
  content: ContentDocument,
  type: EntityTypeDefinition | undefined,
  extractPageText: (body: unknown) => string,
): SemanticSourceText[] {
  const sources: SemanticSourceText[] = []
  const identity = [...new Set([entity.title, ...entity.aliases].map((value) => value.trim()).filter(Boolean))]
  if (identity.length) {
    sources.push({ source: 'identity', pageId: null, label: 'Identidade', text: identity.join('\n') })
  }

  for (const page of content.pages) {
    const text = extractPageText(page.body)
    if (text) sources.push({ source: 'content', pageId: page.id, label: page.title, text })
  }

  for (const property of type?.properties ?? []) {
    if (!textualKinds.has(property.kind) || excludedFields.has(`${entity.type}.${property.key}`)) continue
    const text = sheetText(entity.properties[property.key])
    if (!text || (property.kind === 'enum' && !property.options?.includes(text))) continue
    sources.push({ source: 'sheet', pageId: null, label: property.label, text })
  }

  return sources
}
