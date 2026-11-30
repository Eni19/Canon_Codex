'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  semanticModelVersion, type SemanticFilters, type SemanticIndexJob, type SemanticIndexStatus, type SemanticResult,
} from '@/domain/search/semanticSearch'
import { createSemanticEncoder } from '@/services/search/browserSemanticModel'

const SEARCH_URL = '/api/search/semantic'
const INDEX_URL = `${SEARCH_URL}/index`
const JOBS_URL = `${INDEX_URL}/jobs`
const BATCH_DELAY_MS = 100
const ACTIVE_REFRESH_MS = 1500
const IDLE_REFRESH_MS = 15000

type Encoder = ReturnType<typeof createSemanticEncoder>
type IndexResponse = { status: SemanticIndexStatus }
type JobsResponse = IndexResponse & {
  profile: string
  jobs: SemanticIndexJob[]
}
export type SearchResponse = IndexResponse & { results: SemanticResult[] }
export type IndexActivity = 'idle' | 'preparing' | 'indexing'
type IndexView = { status: SemanticIndexStatus | null; activity: IndexActivity; error: string }
type SearchIndex = (
  query: string, profile: string, filters: SemanticFilters, signal: AbortSignal,
) => Promise<SearchResponse>
type IndexSession = { refresh: () => void; search: SearchIndex }
type IndexContextValue = IndexView & {
  downloadProgress: number | null
  enable: () => void
  refresh: () => void
  search: SearchIndex
}

const SemanticIndexContext = createContext<IndexContextValue | null>(null)

class SemanticRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

async function requestJson<T>(url: string, fallback: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, init).catch(() => {
    init.signal?.throwIfAborted()
    throw new Error(fallback)
  })
  const body = await response.json().catch(() => null)
  if (!response.ok || !body) throw new SemanticRequestError(body?.error ?? fallback, response.status)
  return body as T
}

function sendJson<T>(url: string, fallback: string, signal: AbortSignal, body: object, method = 'POST') {
  return requestJson<T>(url, fallback, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
}

function hasPendingRecords(status: SemanticIndexStatus) {
  return status.available && status.enabled && status.indexed < status.active
}

export function SemanticIndexProvider({ worldId, children }: { worldId: string; children: ReactNode }) {
  const [view, setView] = useState<IndexView>({ status: null, activity: 'idle', error: '' })
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null)
  const session = useRef<IndexSession | null>(null)
  const requestedWorld = useRef<string | null>(null)

  const enable = useCallback(() => {
    if (requestedWorld.current === worldId) return
    requestedWorld.current = worldId
    session.current?.refresh()
  }, [worldId])

  const refresh = useCallback(() => session.current?.refresh(), [])

  const search: SearchIndex = useCallback(async (query, profile, filters, signal) => {
    if (!session.current) throw new Error('O índice semântico está indisponível.')
    return session.current.search(query, profile, filters, signal)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let encoder: Encoder | undefined
    let prepared = false
    let timer: number | undefined
    let checking = false
    let checkAgain = false

    function getEncoder() {
      return encoder ??= createSemanticEncoder((percent) => {
        if (!signal.aborted) setDownloadProgress(percent)
      })
    }

    function finishDownload() {
      if (!signal.aborted) setDownloadProgress(null)
    }

    function publish(status: SemanticIndexStatus, activity: IndexActivity = 'idle') {
      if (!signal.aborted) setView({ status, activity, error: '' })
    }

    async function checkIndex() {
      checking = true
      let delay = IDLE_REFRESH_MS
      let publishingJob = false
      try {
        let { status } = await requestJson<IndexResponse>(
          `${INDEX_URL}?${new URLSearchParams({ worldId })}`,
          'Falha ao consultar o índice.',
          { cache: 'no-store', signal },
        )
        signal.throwIfAborted()

        if (status.available && status.modelVersion !== semanticModelVersion) {
          setView({
            status, activity: 'idle', error: 'Atualize a página para usar o modelo atual da pesquisa semântica.',
          })
          return
        }
        if (status.available && !status.enabled && requestedWorld.current === worldId) {
          publish(status)
          const started = await sendJson<IndexResponse>(INDEX_URL, 'Falha ao iniciar a indexação.', signal, { worldId })
          status = started.status
        }
        if (!hasPendingRecords(status)) {
          publish(status)
          return
        }

        signal.throwIfAborted()
        const model = getEncoder()
        if (!prepared) {
          publish(status, 'preparing')
          await model.prepare().finally(finishDownload)
          signal.throwIfAborted()
          prepared = true
        }

        const batch = await sendJson<JobsResponse>(JOBS_URL, 'Falha ao consultar registros para indexação.', signal, {
          worldId, modelVersion: semanticModelVersion,
        })
        status = batch.status
        publish(status, batch.jobs.length > 0 ? 'indexing' : 'idle')
        for (const { id, sources } of batch.jobs) {
          signal.throwIfAborted()
          const passages = await model.encodeSources(sources)
          signal.throwIfAborted()

          // Salvar um registro de cada vez preserva o trabalho ao fechar a aba.
          publishingJob = true
          const saved = await sendJson<IndexResponse>(JOBS_URL, 'Falha ao salvar o índice.', signal, {
            worldId, modelVersion: semanticModelVersion, profile: batch.profile, jobs: [{ id, passages }],
          }, 'PUT')
          publishingJob = false
          status = saved.status
          publish(status, hasPendingRecords(status) ? 'indexing' : 'idle')
        }
        if (hasPendingRecords(status)) delay = batch.jobs.length > 0 ? BATCH_DELAY_MS : ACTIVE_REFRESH_MS
      } catch (error) {
        if (signal.aborted) return
        if (publishingJob && error instanceof SemanticRequestError && error.status === 409) {
          // Uma edição ou outra aba pode ter atualizado o registro durante a inferência.
          delay = ACTIVE_REFRESH_MS
          setView((current) => ({ ...current, activity: 'idle' }))
        } else {
          prepared = false
          const message = error instanceof Error ? error.message : 'Falha ao atualizar o índice.'
          setView((current) => ({ ...current, activity: 'idle', error: message }))
        }
      } finally {
        checking = false
        if (!signal.aborted) timer = window.setTimeout(checkIndex, checkAgain ? 0 : delay)
        checkAgain = false
      }
    }

    function refreshIndex() {
      if (signal.aborted) return
      if (checking) {
        checkAgain = true
        return
      }
      window.clearTimeout(timer)
      void checkIndex()
    }

    session.current = {
      refresh: refreshIndex,
      async search(query, profile, filters, pageSignal) {
        const request = new AbortController()
        function abortSearch() {
          request.abort()
        }
        signal.addEventListener('abort', abortSearch)
        pageSignal.addEventListener('abort', abortSearch)
        try {
          signal.throwIfAborted()
          pageSignal.throwIfAborted()
          const vector = await getEncoder().encodeQuery(query).finally(finishDownload).catch((error) => {
            prepared = false
            throw error
          })
          request.signal.throwIfAborted()
          return await sendJson<SearchResponse>(SEARCH_URL, 'Falha ao pesquisar.', request.signal, {
            worldId, modelVersion: semanticModelVersion, profile, vector, ...filters,
          })
        } catch (error) {
          if (error instanceof SemanticRequestError && error.status === 409) refreshIndex()
          throw error
        } finally {
          signal.removeEventListener('abort', abortSearch)
          pageSignal.removeEventListener('abort', abortSearch)
        }
      },
    }
    refreshIndex()
    window.addEventListener('focus', refreshIndex)

    return () => {
      controller.abort()
      encoder?.dispose()
      session.current = null
      window.clearTimeout(timer)
      window.removeEventListener('focus', refreshIndex)
    }
  }, [worldId])

  return (
    <SemanticIndexContext.Provider value={{ ...view, downloadProgress, enable, refresh, search }}>
      {children}
    </SemanticIndexContext.Provider>
  )
}

export function useSemanticIndex() {
  const context = useContext(SemanticIndexContext)
  if (!context) throw new Error('useSemanticIndex deve ser usado dentro de SemanticIndexProvider')
  return context
}
