export interface SemanticEncoderSource {
  text: string
  context: string
}

export interface EncodedSemanticPassage {
  sourceIndex: number
  text: string
  vector: number[]
}

type SemanticEncoderOperation =
  | { kind: 'prepare' }
  | { kind: 'query'; text: string }
  | { kind: 'sources'; sources: SemanticEncoderSource[] }

export type SemanticEncoderRequest = SemanticEncoderOperation & { id: number }
type SemanticEncoderResult = {
  prepare: null
  query: number[]
  sources: EncodedSemanticPassage[]
}
export type SemanticEncoderResponse =
  | { id: number; result: SemanticEncoderResult[keyof SemanticEncoderResult] }
  | { id: number; error: string }
  | { downloadProgress: number }

const workerError = 'Não foi possível executar o modelo da pesquisa semântica neste navegador.'

export function createSemanticEncoder(onDownloadProgress?: (percent: number) => void) {
  let worker: Worker | undefined
  let disposed = false
  let nextId = 0
  const pending = new Map<number, {
    resolve: (value: SemanticEncoderResult[keyof SemanticEncoderResult]) => void
    reject: (error: Error) => void
  }>()

  function reset(message: string) {
    worker?.terminate()
    worker = undefined
    for (const request of pending.values()) request.reject(new Error(message))
    pending.clear()
  }

  function startWorker() {
    const started = new Worker(new URL('./browserSemanticWorker.ts', import.meta.url))
    started.onmessage = ({ data }: MessageEvent<SemanticEncoderResponse>) => {
      if (worker !== started) return
      if ('downloadProgress' in data) {
        onDownloadProgress?.(data.downloadProgress)
        return
      }
      const request = pending.get(data.id)
      if (!request) return
      if ('error' in data) {
        reset(data.error)
        return
      }
      pending.delete(data.id)
      request.resolve(data.result)
    }
    const fail = () => {
      if (worker === started) reset(workerError)
    }
    started.onerror = fail
    started.onmessageerror = fail
    return started
  }

  async function request<Operation extends SemanticEncoderOperation>(operation: Operation) {
    if (disposed) throw new Error('Pesquisa semântica encerrada.')
    const active = worker ??= startWorker()
    const id = ++nextId
    return new Promise<SemanticEncoderResult[Operation['kind']]>((resolve, reject) => {
      pending.set(id, {
        resolve: (value) => resolve(value as SemanticEncoderResult[Operation['kind']]),
        reject,
      })
      try {
        active.postMessage({ ...operation, id } satisfies SemanticEncoderRequest)
      } catch {
        reset(workerError)
      }
    })
  }

  return {
    async prepare() {
      await request({ kind: 'prepare' })
    },
    encodeQuery(text: string) {
      return request({ kind: 'query', text })
    },
    encodeSources(sources: SemanticEncoderSource[]) {
      return request({ kind: 'sources', sources })
    },
    dispose() {
      disposed = true
      reset('Pesquisa semântica encerrada.')
    },
  }
}
