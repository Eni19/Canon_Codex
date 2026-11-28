'use client'

import { ScanSearch, Search } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CardPickerField } from '@/components/ui/card-picker'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  semanticLimits, semanticQueryMaxLength,
  type SemanticIndexStatus, type SemanticResult,
} from '@/domain/search/semanticSearch'

const SEARCH_URL = '/api/search/semantic'
const INDEX_URL = `${SEARCH_URL}/index`
const SOURCES: Record<SemanticResult['source'], string> = {
  content: 'Página de conteúdo',
  sheet: 'Ficha',
  identity: 'Identidade',
}
const SCORE_FORMAT = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })
const ALL = 'all'
const ACTIVE_REFRESH_MS = 1500
const IDLE_REFRESH_MS = 15000

type IndexResponse = { status: SemanticIndexStatus }
type SearchResponse = { results: SemanticResult[]; status: SemanticIndexStatus }
type TypeOption = { id: string; label: string }

async function readResponse<T>(url: string, fallback: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init)
  const body = await response.json().catch(() => null)
  if (!response.ok || !body) throw new Error(body?.error ?? fallback)
  return body as T
}

function postJson(body: object): RequestInit {
  return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
}

function indexMessage(status: SemanticIndexStatus) {
  if (!status.available) return 'O índice semântico está indisponível nesta instalação.'
  if (!status.enabled) return 'Iniciando a pesquisa semântica…'
  if (status.preparing) return 'Preparando o modelo local. Na primeira vez, o aplicativo pode baixar as dependências e o modelo.'
  if (status.active === 0 && !status.running) return 'Este mundo ainda não tem registros para indexar.'
  return `${status.indexed} de ${status.active} registros indexados${status.running ? ' · indexação em andamento' : ''}.`
}

export function SemanticSearch({ worldId, types }: { worldId: string; types: TypeOption[] }) {
  const [query, setQuery] = useState('')
  const [source, setSource] = useState<SemanticResult['source'] | typeof ALL>(ALL)
  const [type, setType] = useState('')
  const [limit, setLimit] = useState('10')
  const [status, setStatus] = useState<SemanticIndexStatus | null>(null)
  const [indexError, setIndexError] = useState('')
  const [starting, setStarting] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [search, setSearch] = useState<SearchResponse | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let timer: number | undefined

    async function checkIndex() {
      let delay = IDLE_REFRESH_MS
      try {
        let { status: current } = await readResponse<IndexResponse>(
          `${INDEX_URL}?${new URLSearchParams({ worldId })}`,
          'Falha ao consultar o índice.',
          { cache: 'no-store', signal: controller.signal },
        )
        if (current.available && !current.enabled && !controller.signal.aborted) {
          ({ status: current } = await readResponse<IndexResponse>(
            INDEX_URL, 'Falha ao iniciar a indexação.', { ...postJson({ worldId }), signal: controller.signal },
          ))
        }
        if (!controller.signal.aborted) {
          setStatus(current)
          setIndexError('')
          if (current.running) delay = ACTIVE_REFRESH_MS
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setIndexError(error instanceof Error ? error.message : 'Falha ao consultar o índice.')
        }
      }
      if (!controller.signal.aborted) timer = window.setTimeout(checkIndex, delay)
    }

    void checkIndex()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [worldId, refresh])

  async function startIndex() {
    setStarting(true)
    setIndexError('')
    try {
      const { status: current } = await readResponse<IndexResponse>(
        INDEX_URL, 'Falha ao iniciar a indexação.', postJson({ worldId }),
      )
      setStatus(current)
      setRefresh((value) => value + 1)
    } catch (error) {
      setIndexError(error instanceof Error ? error.message : 'Falha ao iniciar a indexação.')
    } finally {
      setStarting(false)
    }
  }

  const canSearch = Boolean(status?.available && status.enabled && status.indexed > 0)
  const canIndex = status?.available && status.enabled && !status.running && Boolean(status.error)

  async function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedQuery = query.trim()
    if (!trimmedQuery || !canSearch || searching) return
    setSearching(true)
    setSearchError('')
    setSearch(null)
    try {
      const response = await readResponse<SearchResponse>(SEARCH_URL, 'Falha ao pesquisar.', postJson({
        worldId,
        query: trimmedQuery,
        limit: Number(limit),
        source: source === ALL ? undefined : source,
        type: type || undefined,
      }))
      setSearch(response)
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : 'Falha ao pesquisar.')
    } finally {
      setSearching(false)
      setRefresh((value) => value + 1)
    }
  }

  const typeLabels = new Map(types.map(({ id, label }) => [id, label]))
  const indexIssue = indexError || status?.error
  const partial = search && (search.status.running || search.status.indexed < search.status.active || search.status.error)

  return (
    <div className="mt-6 space-y-6">
      <section aria-label="Índice semântico" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">
        <div className="min-w-0 flex-1 text-sm">
          <p role="status" className="text-muted-foreground">
            {status ? indexMessage(status) : indexError ? 'Índice indisponível.' : 'Consultando o índice…'}
          </p>
          {status?.running && !status.preparing && status.active > 0 && (
            <progress
              aria-label="Progresso da indexação"
              max={status.active}
              value={status.indexed}
              className="mt-2 block h-1.5 w-full max-w-xs overflow-hidden rounded-full accent-primary"
            />
          )}
          {indexIssue && <p role="alert" className="mt-1 break-words text-destructive">{indexIssue}</p>}
        </div>
        {canIndex && (
          <Button type="button" variant="outline" disabled={starting} onClick={startIndex}>
            <ScanSearch />
            {starting ? 'Iniciando…' : 'Tentar indexar novamente'}
          </Button>
        )}
        {indexError && !canIndex && (
          <Button type="button" variant="outline" onClick={() => setRefresh((value) => value + 1)}>
            Consultar índice novamente
          </Button>
        )}
      </section>

      <form role="search" aria-label="Pesquisa semântica" onSubmit={submitSearch} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="semantic-query">O que você procura?</Label>
          <div className="flex items-center gap-2">
            <Input
              id="semantic-query" type="search" value={query} maxLength={semanticQueryMaxLength} required
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Ex.: personagens que desapareceram no inverno"
              className="h-9"
            />
            <Button type="submit" size="lg" disabled={!canSearch || !query.trim() || searching}>
              <Search />
              {searching ? 'Pesquisando…' : 'Pesquisar'}
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-2 items-start gap-3 sm:grid-cols-[1fr_1.25fr_auto]">
          <div className="space-y-1.5">
            <Label htmlFor="semantic-source">Origem</Label>
            <Select value={source} onValueChange={(value) => setSource(value as typeof source)}>
              <SelectTrigger id="semantic-source" className="h-9 w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todas</SelectItem>
                {Object.entries(SOURCES).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="semantic-type">Tipo de registro</Label>
            <CardPickerField
              id="semantic-type"
              items={types.map(({ id, label }) => ({ id, title: label }))}
              value={type}
              onChange={setType}
              title="Escolher tipo de registro"
              placeholder="Todos"
              clearable
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="semantic-limit">Limite de resultados</Label>
            <Select value={limit} onValueChange={setLimit}>
              <SelectTrigger id="semantic-limit" className="h-9 w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{semanticLimits.map((value) => <SelectItem key={value} value={String(value)}>{value}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
      </form>

      {searchError && <p role="alert" className="text-sm text-destructive">{searchError}</p>}
      {search && (
        <section aria-labelledby="semantic-results" className="space-y-3">
          <h2 id="semantic-results" className="font-serif text-xl font-medium">Resultados</h2>
          <div role="status" className="space-y-1 text-sm text-muted-foreground">
            <p>{search.results.length === 0 ? 'Nenhum trecho encontrado.' : `${search.results.length} ${search.results.length === 1 ? 'trecho encontrado' : 'trechos encontrados'}.`}</p>
            {partial && <p>A consulta abrange apenas os trechos indexados no momento da pesquisa.</p>}
          </div>
          <ol className="space-y-2">
            {search.results.map((result, index) => {
              const entityHref = `/entity/${encodeURIComponent(result.entityId)}`
              const href = result.pageId && result.source === 'content'
                ? `${entityHref}/content?${new URLSearchParams({ page: result.pageId })}`
                : entityHref
              return (
                <li key={`${result.entityId}:${result.source}:${result.pageId}:${index}`} className="rounded-lg border bg-card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="font-serif text-lg font-medium">
                      <Link href={href} className="rounded-sm text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                        {result.title}
                        {result.label && result.label !== result.title && <> · {result.label}</>}
                      </Link>
                    </h3>
                    <p className="text-xs text-muted-foreground">Similaridade {SCORE_FORMAT.format(result.score)}</p>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge variant="secondary">{typeLabels.get(result.type) ?? result.type}</Badge>
                    <Badge variant="outline">{SOURCES[result.source]}</Badge>
                  </div>
                  <p className="mt-3 text-sm break-words whitespace-pre-line">{result.text}</p>
                </li>
              )
            })}
          </ol>
        </section>
      )}
    </div>
  )
}
