import { z } from 'zod'

export const semanticLimits = [5, 10, 20, 50] as const
export const semanticQueryMaxLength = 500
export const semanticSourceSchema = z.enum(['content', 'sheet', 'identity'])
export type SemanticSource = z.infer<typeof semanticSourceSchema>

export const semanticWorldRequest = z.object({ worldId: z.uuid() })
export const semanticSearchRequest = semanticWorldRequest.extend({
  query: z.string().trim().min(1).max(semanticQueryMaxLength),
  limit: z.literal(semanticLimits).default(10),
  source: semanticSourceSchema.optional(),
  type: z.string().min(1).optional(),
})

export type SemanticSearchRequest = z.output<typeof semanticSearchRequest>
export type SemanticFilters = Pick<SemanticSearchRequest, 'limit' | 'source' | 'type'>

export interface SemanticIndexStatus {
  available: boolean
  enabled: boolean
  active: number
  indexed: number
  running: boolean
  preparing: boolean
  error: string | null
}

export interface SemanticResult {
  entityId: string
  title: string
  type: string
  source: SemanticSource
  pageId: string | null
  label: string
  text: string
  score: number
}
