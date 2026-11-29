import 'server-only'
import type { SemanticFilters, SemanticResult, SemanticSource } from '@/domain/search/semanticSearch'
import { semanticIndexBatchSize } from '@/domain/search/semanticSearch'
import type { SemanticChunk, SemanticSearchRepository } from '@/repositories/contracts/semanticSearchRepository'
import type { SqliteDatabase } from './database'
import { SqliteRecords } from './sqliteRecords'

function normalize(vector: Float32Array): Float32Array {
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0))
  if (!norm || !Number.isFinite(norm)) throw new Error('O modelo gerou um vetor inválido.')
  return vector.map((value) => value / norm)
}

function serialize(vector: Float32Array): Buffer {
  const normalized = normalize(vector)
  const bytes = Buffer.allocUnsafe(normalized.byteLength)
  normalized.forEach((value, position) => bytes.writeFloatLE(value, position * 4))
  return bytes
}

function cosine(query: Float32Array, bytes: Uint8Array): number {
  if (bytes.byteLength !== query.byteLength) throw new Error('Dimensões incompatíveis no índice semântico.')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let sum = 0
  for (let index = 0; index < query.length; index += 1) sum += query[index] * view.getFloat32(index * 4, true)
  return Math.min(1, Math.max(-1, sum))
}

interface SearchRow {
  entity_id: string
  title: string
  type: string
  source: SemanticSource
  page_id: string | null
  label: string
  text: string
  vector: Uint8Array
}

export class SqliteSemanticSearch implements SemanticSearchRepository {
  private readonly records: SqliteRecords

  constructor(private readonly db: SqliteDatabase) {
    this.records = new SqliteRecords(db)
  }

  isEnabled(worldId: string): boolean {
    return this.profile(worldId) !== undefined
  }

  enable(worldId: string): void {
    this.db.write(() => {
      this.db.requireActiveWorld(worldId)
      this.db.connection.prepare("INSERT OR IGNORE INTO semantic_indexes (world_id, profile) VALUES (?, '')").run(worldId)
    })
  }

  useProfile(worldId: string, profile: string): void {
    if (this.profile(worldId) === profile) return
    this.db.write(() => {
      this.db.requireActiveWorld(worldId)
      const current = this.profile(worldId)
      if (current === undefined || current === profile) return
      // A revisão do modelo ou do extrator mudou. A cascata remove os trechos derivados.
      this.db.connection.prepare('DELETE FROM semantic_records WHERE world_id = ?').run(worldId)
      this.db.connection.prepare('UPDATE semantic_indexes SET profile = ? WHERE world_id = ?').run(profile, worldId)
    })
  }

  progress(worldId: string, profile?: string) {
    return this.db.read(() => {
      this.db.requireActiveWorld(worldId)
      const stored = this.profile(worldId)
      const counts = this.db.connection.prepare(`
        SELECT count(*) AS active, count(s.entity_id) AS indexed FROM entities e
        LEFT JOIN semantic_records s ON s.world_id = e.world_id AND s.entity_id = e.id AND s.revision = e.revision
        WHERE e.world_id = ? AND e.deleted_at IS NULL
      `).get(worldId)
      return {
        enabled: stored !== undefined,
        active: Number(counts?.active),
        indexed: stored === profile ? Number(counts?.indexed) : 0,
      }
    })
  }

  pending(worldId: string, profile: string) {
    return this.db.read(() => {
      this.db.requireActiveWorld(worldId)
      return this.profile(worldId) === profile ? this.records.listPendingArticles(worldId, semanticIndexBatchSize) : []
    })
  }

  publish(worldId: string, entityId: string, revision: number, profile: string, chunks: SemanticChunk[]): boolean {
    const payloads = chunks.map((chunk) => ({ ...chunk, vector: serialize(chunk.vector) }))
    return this.db.write(() => {
      const current = this.db.connection.prepare(`
        SELECT e.revision FROM entities e JOIN worlds w ON w.id = e.world_id
        WHERE e.world_id = ? AND e.id = ? AND e.deleted_at IS NULL AND w.deleted_at IS NULL
      `).get(worldId, entityId)
      if (current?.revision !== revision || this.profile(worldId) !== profile) return false
      this.db.connection.prepare('DELETE FROM semantic_records WHERE world_id = ? AND entity_id = ?').run(worldId, entityId)
      this.db.connection.prepare('INSERT INTO semantic_records (world_id, entity_id, revision) VALUES (?, ?, ?)')
        .run(worldId, entityId, revision)
      const insert = this.db.connection.prepare(`
        INSERT INTO semantic_chunks (world_id, entity_id, position, source, page_id, label, text, vector)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      payloads.forEach((chunk, position) => {
        insert.run(worldId, entityId, position, chunk.source, chunk.pageId, chunk.label, chunk.text, chunk.vector)
      })
      return true
    })
  }

  search(worldId: string, profile: string, vector: Float32Array, { limit, source, type }: SemanticFilters): SemanticResult[] {
    const query = normalize(vector)
    return this.db.read(() => {
      this.db.requireActiveWorld(worldId)
      if (this.profile(worldId) !== profile) return []
      const rows = this.db.connection.prepare(`
        SELECT e.id AS entity_id, json_extract(e.document, '$.title') AS title, e.type,
          c.source, c.page_id, c.label, c.text, c.vector
        FROM semantic_chunks c
        JOIN entities e ON e.world_id = c.world_id AND e.id = c.entity_id
        JOIN semantic_records s ON s.world_id = c.world_id AND s.entity_id = c.entity_id AND s.revision = e.revision
        WHERE c.world_id = ? AND e.deleted_at IS NULL
          ${source ? 'AND c.source = ?' : ''}
          ${type ? 'AND e.type = ?' : ''}
        ORDER BY c.entity_id, c.position
      `).iterate(worldId, ...(source ? [source] : []), ...(type ? [type] : [])) as IterableIterator<SearchRow>
      const best = new Map<string, SemanticResult>()
      for (const row of rows) {
        const score = cosine(query, row.vector)
        if ((best.get(row.entity_id)?.score ?? -Infinity) >= score) continue
        best.set(row.entity_id, {
          entityId: row.entity_id, title: row.title, type: row.type,
          source: row.source, pageId: row.page_id, label: row.label, text: row.text, score,
        })
      }
      return [...best.values()]
        .sort((left, right) => right.score - left.score || left.entityId.localeCompare(right.entityId))
        .slice(0, limit)
    })
  }

  private profile(worldId: string): string | undefined {
    return this.db.connection.prepare('SELECT profile FROM semantic_indexes WHERE world_id = ?')
      .get(worldId)?.profile as string | undefined
  }
}
