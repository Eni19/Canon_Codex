import { z } from 'zod'
import model from './semantic-model.json'

export const semanticLimits = [5, 10, 20, 50] as const
export const semanticQueryMaxLength = 500
export const semanticModelVersion = model.version
export const semanticVectorDimensions = model.dimensions
export const semanticIndexBatchSize = 8
export const semanticSourceSchema = z.enum(['content', 'sheet', 'identity'])
export type SemanticSource = z.infer<typeof semanticSourceSchema>

export const semanticWorldRequest = z.object({ worldId: z.uuid() })
export const semanticEncoderRequest = semanticWorldRequest.extend({
  modelVersion: z.string().min(1).max(80),
})
const profileSchema = z.string().regex(/^[a-f0-9]{64}$/)
const vectorSchema = z.array(z.number().min(-1).max(1)).length(semanticVectorDimensions)
  .refine((vector) => vector.some((value) => Math.fround(value) !== 0))

export const semanticSearchRequest = semanticEncoderRequest.extend({
  profile: profileSchema,
  vector: vectorSchema,
  limit: z.literal(semanticLimits).default(10),
  source: semanticSourceSchema.optional(),
  type: z.string().min(1).optional(),
})

export const semanticIndexPublication = semanticEncoderRequest.extend({
  profile: profileSchema,
  jobs: z.array(z.object({
    id: z.uuid(),
    passages: z.array(z.object({
      sourceIndex: z.number().int().nonnegative(),
      text: z.string().min(1),
      vector: vectorSchema,
    })).max(8192),
  })).min(1).max(semanticIndexBatchSize),
})

export type SemanticSearchRequest = z.output<typeof semanticSearchRequest>
export type SemanticFilters = Pick<SemanticSearchRequest, 'limit' | 'source' | 'type'>
export type SemanticIndexPublication = z.output<typeof semanticIndexPublication>

export interface SemanticIndexJob {
  id: string
  sources: { text: string; context: string }[]
}

export interface SemanticIndexStatus {
  available: boolean
  enabled: boolean
  active: number
  indexed: number
  profile?: string
  modelVersion?: string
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
