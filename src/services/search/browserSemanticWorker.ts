import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers'
import semanticModel from '@/domain/search/semantic-model.json'
import type { EncodedSemanticPassage, SemanticEncoderRequest, SemanticEncoderResponse } from './browserSemanticModel'
import { bertTokenOffsets, splitSemanticSources } from './semanticPassages'

const port = self as unknown as {
  onmessage: ((event: MessageEvent<SemanticEncoderRequest>) => void) | null
  postMessage: (message: SemanticEncoderResponse) => void
}

const sequenceLength = 512
let model: FeatureExtractionPipeline | undefined

async function loadModel() {
  env.allowRemoteModels = false
  env.allowLocalModels = true
  env.localModelPath = '/semantic-model/'
  env.useBrowserCache = false // Let the browser's HTTP cache handle the versioned model files.
  const wasm = env.backends.onnx.wasm
  if (!wasm) throw new Error('ONNX WASM unavailable')
  wasm.numThreads = 1
  wasm.proxy = false
  wasm.wasmPaths = new URL(`/semantic-model/${semanticModel.version}/runtime/`, self.location.origin).href

  let lastProgress = -1
  const extractor = await pipeline('feature-extraction', semanticModel.version, {
    device: 'wasm',
    dtype: 'q8',
    local_files_only: true,
    progress_callback(event) {
      if (event.status !== 'progress' || !event.file.endsWith('/model_quantized.onnx')) return
      if (!Number.isFinite(event.progress)) return
      const downloadProgress = Math.floor(event.progress)
      if (downloadProgress === lastProgress) return
      lastProgress = downloadProgress
      port.postMessage({ downloadProgress })
    },
  })
  extractor.tokenizer.model_max_length = sequenceLength
  return extractor
}

async function encode(extractor: FeatureExtractionPipeline, text: string) {
  const embedding = await extractor(text, { pooling: 'mean', normalize: true })
  const vector = Array.from(embedding.data as Float32Array)
  if (vector.length !== semanticModel.dimensions || !vector.every(Number.isFinite)) {
    throw new Error('Invalid semantic vector')
  }
  return vector
}

const interactive: SemanticEncoderRequest[] = []
const indexing: Array<Extract<SemanticEncoderRequest, { kind: 'sources' }>> = []
let processing = false

async function answer(request: SemanticEncoderRequest): Promise<void> {
  model ??= await loadModel()
  const { id } = request
  if (request.kind === 'prepare') {
    port.postMessage({ id, result: null })
    return
  }
  if (request.kind === 'query') {
    port.postMessage({ id, result: await encode(model, request.text) })
    return
  }

  const { tokenizer } = model
  const offsets = (text: string) => bertTokenOffsets(tokenizer, text)
  const capacity = sequenceLength - tokenizer.encode('').length // [CLS] e [SEP]
  const result: EncodedSemanticPassage[] = []
  for (const { sourceIndex, text, input } of splitSemanticSources(request.sources, offsets, capacity)) {
    result.push({ sourceIndex, text, vector: await encode(model, input) })

    // WASM uses one session. Let messages from the page arrive between passages and
    // answer queries before continuing the current record.
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
    let next: SemanticEncoderRequest | undefined
    while ((next = interactive.shift())) await answer(next)
  }
  port.postMessage({ id, result })
}

async function work() {
  processing = true
  let next: SemanticEncoderRequest | undefined
  while ((next = interactive.shift() ?? indexing.shift())) {
    try {
      await answer(next)
    } catch (error) {
      console.error('Falha no modelo da pesquisa semântica.', error)
      port.postMessage({
        id: next.id,
        error: 'Não foi possível carregar ou executar o modelo da pesquisa semântica.',
      })
      // The caller terminates this worker so the WASM session can be initialized again.
      return
    }
  }
  processing = false
}

port.onmessage = ({ data }) => {
  if (data.kind === 'sources') indexing.push(data)
  else interactive.push(data)
  if (!processing) void work()
}
