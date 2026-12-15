import { describe, expect, it } from 'vitest'
import { createZip, normalizeArchiveEntryPath, readZip, ZipError } from './zip'

describe('zip codec', () => {
  it('round-trips UTF-8 text, accented filenames, and binary files', () => {
    const text = new TextEncoder().encode('Conteúdo sintético repetido '.repeat(40))
    const image = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4])

    const archive = createZip([
      { name: 'mundo-teste/world.json', data: text },
      { name: 'mundo-teste/entidades/crônica.txt', data: new TextEncoder().encode('Crônica de teste') },
      { name: 'mundo-teste/assets/1/original.png', data: image },
    ])

    const entries = readZip(archive)
    expect(entries).toHaveLength(3)
    expect(entries[0]).toEqual({ name: 'mundo-teste/world.json', data: text })
    expect(new TextDecoder().decode(entries[1].data)).toBe('Crônica de teste')
    expect(entries[1].name).toBe('mundo-teste/entidades/crônica.txt')
    expect(entries[2]).toEqual({ name: 'mundo-teste/assets/1/original.png', data: image })
  })

  it('rejects corrupted CRC checksums', () => {
    const archive = createZip([{ name: 'a.txt', data: new TextEncoder().encode('dados sintéticos') }])
    const corrupted = new Uint8Array(archive)
    // Flip a byte inside the compressed/stored payload near the local header.
    corrupted[36] ^= 0xff

    expect(() => readZip(corrupted)).toThrow(ZipError)
  })

  it('rejects invalid or empty archives', () => {
    expect(() => readZip(new Uint8Array([1, 2, 3]))).toThrow(ZipError)
    expect(() => readZip(new Uint8Array(40))).toThrow(ZipError)
  })

  it('rejects path traversal, absolute paths, and drive letters', () => {
    expect(() => normalizeArchiveEntryPath('../segredo.txt')).toThrow(ZipError)
    expect(() => normalizeArchiveEntryPath('mundo/../../segredo.txt')).toThrow(ZipError)
    expect(() => normalizeArchiveEntryPath('/etc/passwd')).toThrow(ZipError)
    expect(() => normalizeArchiveEntryPath('C:\\mundo\\world.json')).toThrow(ZipError)
    expect(() => normalizeArchiveEntryPath('mundo/a\0b.txt')).toThrow(ZipError)
  })

  it('enforces maxEntries and maxTotalBytes limits', () => {
    const archive = createZip([
      { name: 'a.txt', data: new TextEncoder().encode('123456') },
      { name: 'b.txt', data: new TextEncoder().encode('123456') },
    ])

    expect(() => readZip(archive, { maxEntries: 1 })).toThrow(ZipError)
    expect(() => readZip(archive, { maxTotalBytes: 8 })).toThrow(ZipError)
  })

  it('reads entries that use a data descriptor (bit 3) by trusting central directory sizes', () => {
    const payload = new TextEncoder().encode('texto sintético sem compressão')
    const archive = createZip([{ name: 'nota.png', data: payload }])
    const patched = Buffer.from(archive)
    // Set bit 3 (data descriptor) in local header and clear local header crc/sizes.
    patched.writeUInt16LE(patched.readUInt16LE(6) | 0x0008, 6)
    patched.writeUInt32LE(0, 14)
    patched.writeUInt32LE(0, 18)
    patched.writeUInt32LE(0, 22)

    const entries = readZip(patched)
    expect(entries).toHaveLength(1)
    expect(entries[0].data).toEqual(payload)
  })
})
