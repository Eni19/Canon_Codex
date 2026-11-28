import 'server-only'
import { execFile, spawn } from 'node:child_process'
import type { ChildProcessByStdio } from 'node:child_process'
import { Socket } from 'node:net'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import type { Readable, Writable } from 'node:stream'
import { promisify } from 'node:util'
import { z } from 'zod'

const startupTimeoutMs = 45_000
const queryTimeoutMs = 12_000
const sourcesTimeoutMs = 90_000
const idleTimeoutMs = 120_000
const retryDelayMs = 10_000
const maxQueuedJobs = 64
const sourceBatchSize = 4
const setupTimeoutMs = 100 * 60_000
const vectorBatchSize = 4

const unavailable = 'Não foi possível carregar o modelo da pesquisa semântica.'
const inferenceFailure = 'Falha ao calcular vetores da pesquisa semântica.'
const setupFailure = 'Não foi possível preparar o ambiente local da pesquisa semântica.'

const execFileAsync = promisify(execFile)
const setupResult = z.union([z.object({ python: z.string().min(1) }), z.object({ error: z.string().min(1) })])
const readyMessage = z.object({ ready: z.string().min(1), dimensions: z.number().int().positive() })
const resultMessage = z.object({ id: z.number().int(), result: z.unknown(), error: z.string().optional() })
const vectorArray = z.array(z.number().finite())
const vectorBatch = z.array(vectorArray)
const sourceResult = z.array(z.object({
  sourceIndex: z.number().int().nonnegative(),
  text: z.string(),
  input: z.string(),
}))

interface SemanticSource {
  text: string
  context: string
}

interface SemanticPassage {
  sourceIndex: number
  text: string
  vector: Float32Array
}

type Operation =
  | { op: 'query'; text: string }
  | { op: 'sources'; sources: SemanticSource[] }
  | { op: 'vectors'; texts: string[] }

type Worker = ChildProcessByStdio<Writable, Readable, null>

interface Job {
  id: number
  operation: Operation
  model: z.infer<typeof readyMessage>
  queueTimeout?: NodeJS.Timeout
  resolve: (result: unknown) => void
  reject: (error: Error) => void
}

interface WorkerConnection {
  process: Worker
  metadata: z.infer<typeof readyMessage> | null
  start: Promise<z.infer<typeof readyMessage>>
  resolveStart: (metadata: z.infer<typeof readyMessage>) => void
  rejectStart: (error: Error) => void
  timeout: NodeJS.Timeout
  activeJob?: Job
}

class SemanticWorker {
  private connection: WorkerConnection | null = null
  private queryQueue: Job[] = []
  private sourceQueue: Job[] = []
  private nextRequestId = 0
  private retryAfter = 0

  async metadata() {
    if (this.connection) return this.connection.start
    if (Date.now() < this.retryAfter) throw new Error(unavailable)
    return this.connect(await preparePython())
  }

  private connect(python: string) {
    if (this.connection) return this.connection.start
    if (Date.now() < this.retryAfter) throw new Error(unavailable)
    const script = resolve(process.cwd(), 'scripts/semantic-search/worker.py')
    const child = spawn(/* turbopackIgnore: true */ python, ['-u', script], {
      stdio: ['pipe', 'pipe', 'ignore'],
      windowsHide: true,
    })
    const start = Promise.withResolvers<z.infer<typeof readyMessage>>()
    const connection: WorkerConnection = {
      process: child,
      metadata: null,
      start: start.promise,
      resolveStart: start.resolve,
      rejectStart: start.reject,
      timeout: setTimeout(() => this.fail(connection, unavailable), startupTimeoutMs),
    }
    this.connection = connection

    const lines = createInterface({ input: child.stdout })
    lines.on('line', (line) => this.receive(connection, line))
    lines.on('close', () => this.fail(connection, unavailable))
    lines.on('error', () => this.fail(connection, unavailable))
    child.on('exit', () => this.fail(connection, unavailable))
    child.on('error', () => this.fail(connection, unavailable))
    child.stdin.on('error', () => this.fail(connection, unavailable))
    child.stdout.on('error', () => this.fail(connection, unavailable))

    // Requests have their own timers. An idle worker must not keep Node running.
    child.unref()
    for (const stream of [child.stdin, child.stdout]) {
      if (stream instanceof Socket) stream.unref()
    }

    return connection.start
  }

  request(operation: Operation, model: z.infer<typeof readyMessage>) {
    if (this.queryQueue.length + this.sourceQueue.length >= maxQueuedJobs) {
      return Promise.reject(new Error('A pesquisa semântica está ocupada.'))
    }
    const promise = Promise.withResolvers<unknown>()
    const queue = operation.op === 'query' ? this.queryQueue : this.sourceQueue
    const job: Job = {
      id: ++this.nextRequestId,
      operation,
      model,
      resolve: promise.resolve,
      reject: promise.reject,
    }
    queue.push(job)
    void this.metadata().then(
      () => {
        if (queue.includes(job)) {
          job.queueTimeout = setTimeout(
            () => this.rejectQueuedJob(queue, job, 'A pesquisa semântica está ocupada.'),
            operation.op === 'query' ? queryTimeoutMs : sourcesTimeoutMs,
          )
        }
        this.dispatch()
      },
      () => this.rejectQueuedJob(queue, job, unavailable),
    )
    return promise.promise
  }

  close() {
    const connection = this.connection
    if (connection) this.fail(connection, unavailable, false)
  }

  private dispatch() {
    const connection = this.connection
    if (!connection?.metadata || connection.activeJob) return
    clearTimeout(connection.timeout)
    let job = this.queryQueue.shift() ?? this.sourceQueue.shift()
    while (job && (
      job.model.ready !== connection.metadata.ready || job.model.dimensions !== connection.metadata.dimensions
    )) {
      clearTimeout(job.queueTimeout)
      job.reject(new Error(unavailable))
      job = this.queryQueue.shift() ?? this.sourceQueue.shift()
    }
    if (!job) {
      connection.timeout = setTimeout(() => this.close(), idleTimeoutMs)
      connection.timeout.unref()
      return
    }

    clearTimeout(job.queueTimeout)
    connection.activeJob = job
    const timeoutMs = job.operation.op === 'query' ? queryTimeoutMs : sourcesTimeoutMs
    connection.timeout = setTimeout(() => this.fail(connection, inferenceFailure), timeoutMs)
    connection.process.stdin.write(JSON.stringify({ id: job.id, ...job.operation }) + '\n')
  }

  private receive(connection: WorkerConnection, line: string) {
    if (this.connection !== connection) return
    let payload: unknown
    try {
      payload = JSON.parse(line)
    } catch {
      this.fail(connection, inferenceFailure)
      return
    }

    if (!connection.metadata) {
      const parsed = readyMessage.safeParse(payload)
      if (!parsed.success) {
        this.fail(connection, unavailable)
        return
      }
      connection.metadata = parsed.data
      connection.resolveStart(parsed.data)
      this.dispatch()
      return
    }

    const parsed = resultMessage.safeParse(payload)
    const job = connection.activeJob
    if (!job || !parsed.success || parsed.data.id !== job.id) {
      this.fail(connection, inferenceFailure)
      return
    }

    connection.activeJob = undefined
    if (parsed.data.error) {
      job.reject(new Error(inferenceFailure))
    } else {
      job.resolve(parsed.data.result)
    }
    this.dispatch()
  }

  private fail(connection: WorkerConnection, message: string, backoff = true) {
    if (this.connection !== connection) return
    this.connection = null
    if (!connection.metadata) runtime.canonSemanticPython = undefined
    this.retryAfter = backoff ? Date.now() + retryDelayMs : 0
    clearTimeout(connection.timeout)
    connection.process.kill('SIGKILL')
    connection.process.stdin.destroy()
    connection.process.stdout.destroy()
    connection.rejectStart(new Error(message))
    connection.activeJob?.reject(new Error(message))
    this.rejectQueue(message)
  }

  private rejectQueue(message: string) {
    for (const job of [...this.queryQueue, ...this.sourceQueue]) {
      clearTimeout(job.queueTimeout)
      job.reject(new Error(message))
    }
    this.queryQueue.length = 0
    this.sourceQueue.length = 0
  }

  private rejectQueuedJob(queue: Job[], job: Job, message: string) {
    const index = queue.indexOf(job)
    if (index === -1) return
    queue.splice(index, 1)
    clearTimeout(job.queueTimeout)
    job.reject(new Error(message))
  }
}

export class LocalSemanticModel {
  readonly key: string

  private constructor(
    private readonly worker: SemanticWorker,
    private readonly metadata: z.infer<typeof readyMessage>,
  ) {
    this.key = metadata.ready
  }

  static async connect() {
    const worker = runtime.canonLocalSemanticWorker ??= new SemanticWorker()
    return new LocalSemanticModel(worker, await worker.metadata())
  }

  async encodeQuery(text: string) {
    const response = vectorArray.safeParse(await this.worker.request({ op: 'query', text }, this.metadata))
    if (!response.success) throw new Error(inferenceFailure)
    return this.vector(response.data)
  }

  async encodeSources(input: SemanticSource[]): Promise<SemanticPassage[]> {
    const result: SemanticPassage[] = []
    for (let offset = 0; offset < input.length; offset += sourceBatchSize) {
      const sources = input.slice(offset, offset + sourceBatchSize)
      const batch = sourceResult.safeParse(await this.worker.request({ op: 'sources', sources }, this.metadata))
      if (!batch.success || batch.data.some(({ sourceIndex }) => sourceIndex >= sources.length)) {
        throw new Error(inferenceFailure)
      }
      for (let start = 0; start < batch.data.length; start += vectorBatchSize) {
        const passages = batch.data.slice(start, start + vectorBatchSize)
        const texts = passages.map((passage) => passage.input)
        const vectors = vectorBatch.safeParse(await this.worker.request({ op: 'vectors', texts }, this.metadata))
        if (!vectors.success || vectors.data.length !== passages.length) throw new Error(inferenceFailure)
        passages.forEach(({ sourceIndex, text }, index) => {
          result.push({ sourceIndex: offset + sourceIndex, text, vector: this.vector(vectors.data[index]) })
        })
      }
    }
    return result
  }

  close() {
    this.worker.close()
  }

  private vector(values: number[]) {
    if (values.length !== this.metadata.dimensions) throw new Error(inferenceFailure)
    return Float32Array.from(values)
  }
}

const runtime = globalThis as typeof globalThis & {
  canonLocalSemanticWorker?: SemanticWorker
  canonSemanticPython?: Promise<string>
}

export class SemanticSetupError extends Error {}

function preparePython(): Promise<string> {
  return runtime.canonSemanticPython ??= runSetup().catch((error: unknown) => {
    runtime.canonSemanticPython = undefined
    throw error
  })
}

async function runSetup(): Promise<string> {
  const script = resolve(process.cwd(), 'scripts/semantic-search/setup.mjs')
  const output = await execFileAsync(/* turbopackIgnore: true */ process.execPath, [script, '--json'], {
    timeout: setupTimeoutMs,
    windowsHide: true,
  }).then(({ stdout }) => stdout, (error: { stdout?: string }) => error.stdout ?? '')
  let response: unknown
  try {
    response = JSON.parse(output)
  } catch {
    throw new SemanticSetupError(setupFailure)
  }
  const parsed = setupResult.safeParse(response)
  if (!parsed.success) throw new SemanticSetupError(setupFailure)
  if ('error' in parsed.data) throw new SemanticSetupError(parsed.data.error)
  return parsed.data.python
}

export function getLocalSemanticModel(): Promise<LocalSemanticModel> {
  return LocalSemanticModel.connect()
}
