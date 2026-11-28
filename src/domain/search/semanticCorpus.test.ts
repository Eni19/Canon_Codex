import { describe, expect, it } from 'vitest'
import { authoredContentText } from '@/components/editor/content-text'
import type { ContentDocument } from '@/domain/content/contentDocument'
import type { Entity } from '@/domain/entities/entity'
import type { EntityTypeDefinition } from '@/domain/entities/entityType'
import { extractSemanticSources } from './semanticCorpus'

const entity: Entity = {
  id: '907c1e2e-35ef-491b-9241-4c155ef5c6c7',
  worldId: 'world-example',
  type: 'evidence',
  title: 'Carta de Exemplo',
  slug: 'carta-de-exemplo',
  aliases: ['Carta da Ponte', ' Carta da Ponte ', ' '],
  tags: ['etiqueta'],
  properties: {},
  relations: [],
  schemaVersion: 4,
  createdAt: '2026-11-28T12:00:00.000Z',
  updatedAt: '2026-11-28T12:00:00.000Z',
}

const emptyContent: ContentDocument = {
  format: 'tiptap-json',
  schemaVersion: 2,
  pages: [{ id: 'empty', title: 'Principal', body: null }],
}

const evidence: EntityTypeDefinition = {
  id: 'evidence',
  label: 'Evidência',
  pluralLabel: 'Evidências',
  icon: 'Circle',
  layout: [],
  showInSidebar: false,
  properties: [
    { key: 'origin', label: 'Origem', kind: 'text' },
    { key: 'presentation', label: 'Apresentação', kind: 'textarea' },
    { key: 'format', label: 'Formato', kind: 'enum', options: ['Papel', 'Tábua'] },
    { key: 'falseFormat', label: 'Formato legado', kind: 'enum', options: ['Papel'] },
    { key: 'contextualDescription', label: 'Notas contextuais', kind: 'textarea' },
    { key: 'related', label: 'Passagem relacionada', kind: 'reference' },
    { key: 'relatedList', label: 'Locais relacionados', kind: 'referenceList' },
    { key: 'structured', label: 'Estruturado', kind: 'textarea' },
    { key: 'serialized', label: 'Serializado', kind: 'text' },
    { key: 'identifier', label: 'Identificador', kind: 'text' },
  ],
}

describe('extractSemanticSources', () => {
  it('separa as páginas e mantém a ordem e os limites dos blocos autorais', () => {
    const text = (text: string) => ({ type: 'text', text })
    const paragraph = (content: unknown[]) => ({ type: 'paragraph', content })
    const content: ContentDocument = {
      ...emptyContent,
      pages: [
        {
          id: 'first',
          title: 'A ponte',
          body: {
            type: 'doc',
            content: [
              { type: 'heading', content: [text('Capítulo '), { ...text('inicial'), marks: [{ type: 'bold' }] }] },
              paragraph([text('Na ponte'), { type: 'hardBreak' }, text('havia um farol.')]),
              { type: 'image', attrs: { src: 'asset-id', alt: 'metadados da imagem' } },
              { type: 'callout', content: [paragraph([text('As chaves chegaram ontem.')])] },
              {
                type: 'bulletList',
                content: [{ type: 'listItem', content: [paragraph([text('Sal')]), paragraph([text('Pão')])] }],
              },
              paragraph([{ type: 'entityLink', attrs: { entityId: entity.id, label: 'Outra carta' } }]),
              { type: 'unknown', content: [paragraph([text('Estrutura fora do editor')])] },
              paragraph([{ type: 'die', attrs: { sides: 6 } }]),
            ],
          },
        },
        ...emptyContent.pages,
        { id: 'second', title: 'O farol', body: { type: 'doc', content: [paragraph([text('Aceso.')])] } },
      ],
    }

    expect(extractSemanticSources(entity, content, undefined, authoredContentText)).toEqual([
      { source: 'identity', pageId: null, label: 'Identidade', text: 'Carta de Exemplo\nCarta da Ponte' },
      {
        source: 'content',
        pageId: 'first',
        label: 'A ponte',
        text: 'Capítulo inicial\n\nNa ponte\nhavia um farol.\n\nAs chaves chegaram ontem.\n\nSal\n\nPão',
      },
      { source: 'content', pageId: 'second', label: 'O farol', text: 'Aceso.' },
    ])
  })

  it('extrai as propriedades textuais declaradas e visíveis da ficha', () => {
    const record = {
      ...entity,
      properties: {
        origin: ' Litoral ',
        presentation: 'Um aviso.\n\nUma despedida.',
        format: 'Papel',
        falseFormat: 'Desconhecido',
        contextualDescription: 'Informação reservada',
        related: entity.id,
        relatedList: [entity.id],
        structured: [{ information: 'Texto arbitrário' }],
        serialized: '{"information":"Texto arbitrário"}',
        identifier: entity.id,
        undeclared: 'Propriedade sem declaração',
      },
    }

    const sources = extractSemanticSources(record, emptyContent, evidence, authoredContentText)
    expect(sources.slice(1)).toEqual([
      { source: 'sheet', pageId: null, label: 'Origem', text: 'Litoral' },
      { source: 'sheet', pageId: null, label: 'Apresentação', text: 'Um aviso.\n\nUma despedida.' },
      { source: 'sheet', pageId: null, label: 'Formato', text: 'Papel' },
    ])
  })
})
