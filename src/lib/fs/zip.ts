import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib'

const LOCAL_FILE_SIGNATURE = 0x04034b50
const CENTRAL_DIR_SIGNATURE = 0x02014b50
const END_OF_CENTRAL_DIR_SIGNATURE = 0x06054b50
const ZIP64_END_SIGNATURE = 0x06064b50
const ZIP64_LOCATOR_SIGNATURE = 0x07064b50

const METHOD_STORE = 0
const METHOD_DEFLATE = 8
const FLAG_UTF8 = 0x0800
const FLAG_ENCRYPTED = 0x0001

const MAX_UINT16 = 0xffff
const MAX_UINT32 = 0xffffffff
const DEFAULT_MAX_ENTRIES = 50_000
const DEFAULT_MAX_TOTAL_BYTES = 1024 * 1024 * 1024 // 1 GiB

const INCOMPRESSIBLE_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.zip', '.gz', '.br', '.mp3', '.ogg', '.mp4', '.webm',
])

export interface ZipEntry {
  name: string
  data: Uint8Array
}

export interface ReadZipLimits {
  maxEntries?: number
  maxTotalBytes?: number
}

export class ZipError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ZipError'
  }
}

/** Validates and normalizes an archive entry path, blocking traversal or absolute paths. */
export function normalizeArchiveEntryPath(rawName: string): string {
  if (rawName.includes('\0')) throw new ZipError('O arquivo compactado contém um caminho inválido.')
  const normalized = rawName.replace(/\\/g, '/')
  if (!normalized || normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) {
    throw new ZipError(`Caminho inválido no arquivo compactado: “${rawName}”.`)
  }
  const segments = normalized.split('/').filter((segment) => segment.length > 0 && segment !== '.')
  if (segments.length === 0) throw new ZipError(`Caminho inválido no arquivo compactado: “${rawName}”.`)
  if (segments.some((segment) => segment === '..')) {
    throw new ZipError(`Caminho inválido no arquivo compactado: “${rawName}”.`)
  }
  return segments.join('/')
}

function shouldIgnoreMetadataPath(normalized: string): boolean {
  const parts = normalized.split('/')
  if (parts[0] === '__MACOSX') return true
  const base = parts[parts.length - 1]
  return base === '.DS_Store' || base === 'Thumbs.db'
}

function dosTimestamp(date: Date): { time: number; date: number } {
  const year = Math.min(Math.max(date.getFullYear(), 1980), 2107)
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2)
  return { time: dosTime, date: dosDate }
}

function isPrecompressed(name: string): boolean {
  const dot = name.lastIndexOf('.')
  if (dot === -1) return false
  return INCOMPRESSIBLE_EXTENSIONS.has(name.slice(dot).toLowerCase())
}

function concatBytes(chunks: Uint8Array[], totalLength: number): Uint8Array {
  const output = new Uint8Array(totalLength)
  let offset = 0
  for (const chunk of chunks) {
    output.set(chunk, offset)
    offset += chunk.byteLength
  }
  return output
}

/** Creates a standard ZIP buffer from in-memory entries using Store or Deflate. */
export function createZip(entries: ZipEntry[], modifiedAt = new Date()): Uint8Array {
  if (entries.length > MAX_UINT16) throw new ZipError('O arquivo excede o limite de entradas suportado.')
  const { time, date } = dosTimestamp(modifiedAt)
  const localParts: Uint8Array[] = []
  const centralParts: Uint8Array[] = []
  let localOffset = 0
  let centralSize = 0
  const seen = new Set<string>()

  for (const entry of entries) {
    const cleanName = normalizeArchiveEntryPath(entry.name)
    if (seen.has(cleanName)) throw new ZipError(`Entrada duplicada ao gerar o arquivo: “${cleanName}”.`)
    seen.add(cleanName)

    const nameBytes = Buffer.from(cleanName, 'utf8')
    const raw = entry.data
    const checksum = crc32(raw) >>> 0

    let method = METHOD_STORE
    let payload: Uint8Array = raw
    if (raw.byteLength > 0 && !isPrecompressed(cleanName)) {
      const deflated = deflateRawSync(raw)
      if (deflated.byteLength < raw.byteLength) {
        method = METHOD_DEFLATE
        payload = deflated
      }
    }

    if (localOffset + 30 + nameBytes.byteLength + payload.byteLength > MAX_UINT32) {
      throw new ZipError('O mundo excede o limite de 4 GiB para exportação em .zip.')
    }

    const localHeader = Buffer.alloc(30)
    localHeader.writeUInt32LE(LOCAL_FILE_SIGNATURE, 0)
    localHeader.writeUInt16LE(20, 4)
    localHeader.writeUInt16LE(FLAG_UTF8, 6)
    localHeader.writeUInt16LE(method, 8)
    localHeader.writeUInt16LE(time, 10)
    localHeader.writeUInt16LE(date, 12)
    localHeader.writeUInt32LE(checksum, 14)
    localHeader.writeUInt32LE(payload.byteLength, 18)
    localHeader.writeUInt32LE(raw.byteLength, 22)
    localHeader.writeUInt16LE(nameBytes.byteLength, 26)
    localHeader.writeUInt16LE(0, 28)

    localParts.push(localHeader, nameBytes, payload)

    const centralHeader = Buffer.alloc(46)
    centralHeader.writeUInt32LE(CENTRAL_DIR_SIGNATURE, 0)
    centralHeader.writeUInt16LE(20, 4)
    centralHeader.writeUInt16LE(20, 6)
    centralHeader.writeUInt16LE(FLAG_UTF8, 8)
    centralHeader.writeUInt16LE(method, 10)
    centralHeader.writeUInt16LE(time, 12)
    centralHeader.writeUInt16LE(date, 14)
    centralHeader.writeUInt32LE(checksum, 16)
    centralHeader.writeUInt32LE(payload.byteLength, 20)
    centralHeader.writeUInt32LE(raw.byteLength, 24)
    centralHeader.writeUInt16LE(nameBytes.byteLength, 28)
    centralHeader.writeUInt16LE(0, 30)
    centralHeader.writeUInt16LE(0, 32)
    centralHeader.writeUInt16LE(0, 34)
    centralHeader.writeUInt16LE(0, 36)
    centralHeader.writeUInt32LE(0, 38)
    centralHeader.writeUInt32LE(localOffset, 42)

    centralParts.push(centralHeader, nameBytes)
    localOffset += 30 + nameBytes.byteLength + payload.byteLength
    centralSize += 46 + nameBytes.byteLength
  }

  const endRecord = Buffer.alloc(22)
  endRecord.writeUInt32LE(END_OF_CENTRAL_DIR_SIGNATURE, 0)
  endRecord.writeUInt16LE(0, 4)
  endRecord.writeUInt16LE(0, 6)
  endRecord.writeUInt16LE(entries.length, 8)
  endRecord.writeUInt16LE(entries.length, 10)
  endRecord.writeUInt32LE(centralSize, 12)
  endRecord.writeUInt32LE(localOffset, 16)
  endRecord.writeUInt16LE(0, 20)

  return concatBytes([...localParts, ...centralParts, endRecord], localOffset + centralSize + 22)
}

function findEndOfCentralDirectory(view: Buffer): number {
  const minOffset = Math.max(0, view.byteLength - 22 - MAX_UINT16)
  for (let offset = view.byteLength - 22; offset >= minOffset; offset -= 1) {
    if (view.readUInt32LE(offset) !== END_OF_CENTRAL_DIR_SIGNATURE) continue
    const commentLength = view.readUInt16LE(offset + 20)
    if (offset + 22 + commentLength === view.byteLength) return offset
  }
  throw new ZipError('O arquivo selecionado não é um .zip válido ou está corrompido.')
}

function readDataSlice(
  view: Buffer,
  localOffset: number,
  compressedSize: number,
  uncompressedSize: number,
  method: number,
  expectedCrc: number,
  name: string,
): Uint8Array {
  if (localOffset + 30 > view.byteLength || view.readUInt32LE(localOffset) !== LOCAL_FILE_SIGNATURE) {
    throw new ZipError(`Cabeçalho inválido para “${name}” no arquivo .zip.`)
  }
  const nameLen = view.readUInt16LE(localOffset + 26)
  const extraLen = view.readUInt16LE(localOffset + 28)
  const dataStart = localOffset + 30 + nameLen + extraLen
  const dataEnd = dataStart + compressedSize
  if (dataEnd > view.byteLength) {
    throw new ZipError(`Os dados de “${name}” estão truncados no arquivo .zip.`)
  }
  const compressed = view.subarray(dataStart, dataEnd)

  let output: Uint8Array
  if (method === METHOD_STORE) {
    if (compressed.byteLength !== uncompressedSize) {
      throw new ZipError(`Tamanho inconsistente para “${name}” no arquivo .zip.`)
    }
    output = new Uint8Array(compressed)
  } else if (method === METHOD_DEFLATE) {
    try {
      output = new Uint8Array(inflateRawSync(compressed, { maxOutputLength: uncompressedSize }))
    } catch {
      throw new ZipError(`Não foi possível descomprimir “${name}” do arquivo .zip.`)
    }
    if (output.byteLength !== uncompressedSize) {
      throw new ZipError(`Tamanho descomprimido inesperado para “${name}” no arquivo .zip.`)
    }
  } else {
    throw new ZipError(`Método de compressão não suportado para “${name}” no arquivo .zip.`)
  }

  if ((crc32(output) >>> 0) !== expectedCrc) {
    throw new ZipError(`Arquivo corrompido (CRC inválido) em “${name}”.`)
  }
  return output
}

/** Reads and validates all non-directory entries from a ZIP buffer. */
export function readZip(buffer: Uint8Array, limits?: ReadZipLimits): ZipEntry[] {
  const maxEntries = limits?.maxEntries ?? DEFAULT_MAX_ENTRIES
  const maxTotalBytes = limits?.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES
  if (buffer.byteLength < 22) {
    throw new ZipError('O arquivo selecionado não é um .zip válido.')
  }
  const view = Buffer.from(buffer.buffer, buffer.byteOffset, buffer.byteLength)
  const eocdOffset = findEndOfCentralDirectory(view)
  if (eocdOffset >= 20 && view.readUInt32LE(eocdOffset - 20) === ZIP64_LOCATOR_SIGNATURE) {
    throw new ZipError('Arquivos ZIP64 não são suportados.')
  }

  const diskNumber = view.readUInt16LE(eocdOffset + 4)
  const cdDisk = view.readUInt16LE(eocdOffset + 6)
  const entriesOnDisk = view.readUInt16LE(eocdOffset + 8)
  const totalEntries = view.readUInt16LE(eocdOffset + 10)
  const centralSize = view.readUInt32LE(eocdOffset + 12)
  const centralOffset = view.readUInt32LE(eocdOffset + 16)

  if (
    diskNumber !== 0
    || cdDisk !== 0
    || entriesOnDisk !== totalEntries
    || entriesOnDisk === MAX_UINT16
    || centralSize === MAX_UINT32
    || centralOffset === MAX_UINT32
  ) {
    if (view.readUInt32LE(0) === ZIP64_END_SIGNATURE || entriesOnDisk === MAX_UINT16 || centralOffset === MAX_UINT32) {
      throw new ZipError('Arquivos ZIP64 não são suportados.')
    }
    throw new ZipError('Arquivos .zip divididos em múltiplos volumes não são suportados.')
  }
  if (totalEntries > maxEntries) {
    throw new ZipError('O arquivo .zip contém mais entradas do que o permitido.')
  }
  if (centralOffset + centralSize > eocdOffset) {
    throw new ZipError('O índice central do arquivo .zip está corrompido.')
  }

  const entries: ZipEntry[] = []
  let cursor = centralOffset
  let totalUncompressed = 0

  for (let index = 0; index < totalEntries; index += 1) {
    if (cursor + 46 > centralOffset + centralSize || view.readUInt32LE(cursor) !== CENTRAL_DIR_SIGNATURE) {
      throw new ZipError('Entrada inválida no índice do arquivo .zip.')
    }
    const flags = view.readUInt16LE(cursor + 8)
    if (flags & FLAG_ENCRYPTED) {
      throw new ZipError('Arquivos .zip protegidos por senha ou criptografia não são suportados.')
    }
    const method = view.readUInt16LE(cursor + 10)
    const expectedCrc = view.readUInt32LE(cursor + 16)
    const compressedSize = view.readUInt32LE(cursor + 20)
    const uncompressedSize = view.readUInt32LE(cursor + 24)
    const nameLen = view.readUInt16LE(cursor + 28)
    const extraLen = view.readUInt16LE(cursor + 30)
    const commentLen = view.readUInt16LE(cursor + 32)
    const localOffset = view.readUInt32LE(cursor + 42)
    const headerEnd = cursor + 46 + nameLen + extraLen + commentLen
    if (headerEnd > centralOffset + centralSize) {
      throw new ZipError('Entrada truncada no índice do arquivo .zip.')
    }

    const rawName = view.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8')
    cursor = headerEnd

    if (rawName.endsWith('/') || rawName.endsWith('\\')) continue
    const normalized = normalizeArchiveEntryPath(rawName)
    if (shouldIgnoreMetadataPath(normalized)) continue

    totalUncompressed += uncompressedSize
    if (totalUncompressed > maxTotalBytes) {
      throw new ZipError('O conteúdo descomprimido do arquivo .zip excede o limite permitido.')
    }

    const data = readDataSlice(view, localOffset, compressedSize, uncompressedSize, method, expectedCrc, normalized)
    entries.push({ name: normalized, data })
  }

  return entries
}
