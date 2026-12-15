import 'server-only'

import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { World } from '@/domain/worlds/world'
import { getWorldDir } from '@/lib/fs/paths'
import { createZip, normalizeArchiveEntryPath, readZip, ZipError, type ZipEntry } from '@/lib/fs/zip'
import { slugify } from '@/lib/slugify'
import { getSqliteWorldRepository } from '@/repositories'
import { assetVariantFileName } from '@/repositories/assetImages'
import { resolveWorldDir } from '@/repositories/filesystem/worldDirRegistry'
import { readLegacySource, type LegacyWorld } from '@/repositories/sqlite/legacy-source'
import { importWorldsFromFolder, WorldImportError } from '@/services/worlds/worldLibrary'

export class WorldNotFoundError extends Error {
  constructor(worldId: string) {
    super(`Mundo não encontrado: ${worldId}`)
    this.name = 'WorldNotFoundError'
  }
}

export interface UploadedWorldFile {
  relativePath: string
  bytes: Uint8Array
}

function jsonBytes(value: unknown): Uint8Array {
  return Buffer.from(JSON.stringify(value, null, 2), 'utf8')
}

async function loadActiveWorldSnapshot(worldId: string): Promise<LegacyWorld> {
  const sqlite = getSqliteWorldRepository()
  if (sqlite) {
    try {
      return sqlite.exportActiveWorld(worldId)
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('World not found:')) {
        throw new WorldNotFoundError(worldId)
      }
      throw error
    }
  }

  let worldDir: string
  try {
    worldDir = await resolveWorldDir(worldId)
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('World not found:')) {
      throw new WorldNotFoundError(worldId)
    }
    throw error
  }

  const [snapshot] = await readLegacySource(getWorldDir(worldDir), 'folder')
  if (!snapshot || snapshot.world.id !== worldId || snapshot.deletedAt !== null) {
    throw new WorldNotFoundError(worldId)
  }
  return {
    ...snapshot,
    entities: snapshot.entities.filter((item) => item.deletedAt === null),
    assets: snapshot.assets.filter((item) => item.deletedAt === null),
    boards: snapshot.boards.filter((item) => item.deletedAt === null),
    scenes: snapshot.scenes.filter((item) => item.deletedAt === null),
    playlists: snapshot.playlists.filter((item) => item.deletedAt === null),
    histories: [],
  }
}

/** Builds a portable `.zip` archive containing all active data of a world. */
export async function exportWorldZip(worldId: string): Promise<{ filename: string; bytes: Uint8Array }> {
  const snapshot = await loadActiveWorldSnapshot(worldId)
  const root = slugify(snapshot.world.slug || snapshot.world.name) || 'codex'
  const entries: ZipEntry[] = [
    { name: `${root}/world.json`, data: jsonBytes(snapshot.world) },
  ]

  for (const item of snapshot.entities) {
    entries.push({ name: `${root}/entities/${item.entity.id}/metadata.json`, data: jsonBytes(item.entity) })
    if (item.content) {
      entries.push({ name: `${root}/entities/${item.entity.id}/content.json`, data: jsonBytes(item.content) })
    }
    if (item.timeline) {
      entries.push({ name: `${root}/entities/${item.entity.id}/timeline.json`, data: jsonBytes(item.timeline) })
    }
  }

  for (const item of snapshot.assets) {
    entries.push({ name: `${root}/assets/${item.asset.id}/asset.json`, data: jsonBytes(item.asset) })
    for (const variant of item.variants) {
      const fileName = assetVariantFileName(variant.variant, item.asset.mimeType)
      entries.push({ name: `${root}/assets/${item.asset.id}/${fileName}`, data: variant.readBytes() })
    }
  }

  for (const board of snapshot.boards) {
    entries.push({ name: `${root}/boards/${board.document.id}/board.json`, data: jsonBytes(board.document) })
  }
  for (const scene of snapshot.scenes) {
    entries.push({ name: `${root}/scenes/${scene.document.id}/scene.json`, data: jsonBytes(scene.document) })
  }
  for (const playlist of snapshot.playlists) {
    entries.push({ name: `${root}/playlists/${playlist.document.id}/playlist.json`, data: jsonBytes(playlist.document) })
  }
  if (snapshot.graphSettings) {
    entries.push({ name: `${root}/relationship-graph.json`, data: jsonBytes(snapshot.graphSettings) })
  }

  return {
    filename: `${root}.zip`,
    bytes: createZip(entries),
  }
}

async function importFromEntries(entries: ZipEntry[]): Promise<World[]> {
  if (entries.length === 0) {
    throw new WorldImportError('Nenhum arquivo válido foi encontrado para importação.')
  }
  const tempRoot = await mkdtemp(path.join(tmpdir(), 'canon-codex-import-'))
  try {
    const resolvedRoot = path.resolve(tempRoot)
    for (const entry of entries) {
      const cleanPath = normalizeArchiveEntryPath(entry.name)
      const destination = path.resolve(resolvedRoot, cleanPath)
      const relative = path.relative(resolvedRoot, destination)
      if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
        throw new WorldImportError(`Caminho inválido encontrado na importação: “${entry.name}”.`)
      }
      await mkdir(path.dirname(destination), { recursive: true })
      await writeFile(destination, entry.data)
    }
    return await importWorldsFromFolder(resolvedRoot)
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
}

/** Extracts a `.zip` package in a temporary workspace and imports its worlds into the library. */
export async function importWorldsFromZip(bytes: Uint8Array): Promise<World[]> {
  if (bytes.byteLength === 0) throw new WorldImportError('O arquivo .zip selecionado está vazio.')
  let entries: ZipEntry[]
  try {
    entries = readZip(bytes)
  } catch (error) {
    if (error instanceof ZipError) throw new WorldImportError(error.message)
    throw new WorldImportError('Não foi possível ler o arquivo .zip selecionado.')
  }
  return importFromEntries(entries)
}

function shouldIgnoreUploadedPath(normalized: string): boolean {
  const parts = normalized.split('/')
  if (parts[0] === '__MACOSX') return true
  const base = parts[parts.length - 1]
  return base === '.DS_Store' || base === 'Thumbs.db'
}

/** Imports worlds from files selected via browser directory picker (`webkitdirectory`). */
export async function importWorldsFromUploadedFiles(files: UploadedWorldFile[]): Promise<World[]> {
  if (files.length === 0) throw new WorldImportError('Selecione uma pasta com os arquivos do mundo.')
  const entries: ZipEntry[] = []
  try {
    for (const file of files) {
      const normalized = normalizeArchiveEntryPath(file.relativePath)
      if (shouldIgnoreUploadedPath(normalized)) continue
      entries.push({ name: normalized, data: file.bytes })
    }
  } catch (error) {
    if (error instanceof ZipError) throw new WorldImportError(error.message)
    throw new WorldImportError('A pasta selecionada contém caminhos inválidos.')
  }
  return importFromEntries(entries)
}
