import type { ContentDocument } from '@/domain/content/contentDocument'
import type { Entity } from '@/domain/entities/entity'
import type { SemanticFilters, SemanticResult, SemanticSource } from '@/domain/search/semanticSearch'

export interface SemanticArticle {
  entity: Entity
  content: ContentDocument
  revision: number
}

export interface SemanticChunk {
  source: SemanticSource
  pageId: string | null
  label: string
  text: string
  vector: Float32Array
}

export interface SemanticSearchRepository {
  isEnabled(worldId: string): boolean
  enable(worldId: string): void
  useProfile(worldId: string, profile: string): void
  progress(worldId: string, profile?: string): { enabled: boolean; active: number; indexed: number }
  pending(worldId: string, profile: string): SemanticArticle[]
  publish(worldId: string, entityId: string, revision: number, profile: string, chunks: SemanticChunk[]): boolean
  search(worldId: string, profile: string, vector: Float32Array, filters: SemanticFilters): SemanticResult[]
}
