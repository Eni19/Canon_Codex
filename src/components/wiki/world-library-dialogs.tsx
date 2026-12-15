'use client'

import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, FileArchive, FolderOpen, FolderTree, Loader2 } from 'lucide-react'
import { createWorldAction, importWorldAction, type WorldLibraryActionState } from '@/app/actions/worlds'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

const initialState: WorldLibraryActionState = {}

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void }
type ImportMode = 'zip' | 'directory' | 'path'

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function CreateWorldDialog({ open, onOpenChange }: DialogProps) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="gap-5 p-6 sm:max-w-md">
      <DialogHeader>
        <DialogTitle className="text-xl">Criar um Codex</DialogTitle>
        <DialogDescription>Um novo mundo com todas as categorias padrão, pronto para receber seu conteúdo.</DialogDescription>
      </DialogHeader>
      {/* Mounted only while open, so the action state (and any error) resets between openings. */}
      <CreateWorldForm/>
    </DialogContent>
  </Dialog>
}

function CreateWorldForm() {
  const [state, action, pending] = useActionState(createWorldAction, initialState)
  return <form action={action} className="grid gap-4">
    <div className="grid gap-2">
      <Label htmlFor="world-name">Nome</Label>
      <Input id="world-name" name="name" required autoFocus placeholder="Nome do mundo"/>
    </div>
    <div className="grid gap-2">
      <Label htmlFor="world-description">Descrição <span className="font-normal text-muted-foreground">(opcional)</span></Label>
      <Textarea id="world-description" name="description" rows={3} placeholder="Uma breve apresentação do mundo"/>
    </div>
    {state.error && <FormError>{state.error}</FormError>}
    <DialogFooter className="-mx-6 -mb-6 mt-1 px-6">
      <SubmitButton pending={pending} pendingLabel="Criando…">Criar e abrir</SubmitButton>
    </DialogFooter>
  </form>
}

export function ImportWorldDialog({ open, onOpenChange }: DialogProps) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="gap-5 p-6 sm:max-w-lg">
      <DialogHeader>
        <DialogTitle className="text-xl">Importar mundo</DialogTitle>
        <DialogDescription>
          Escolha um arquivo <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em] text-foreground">.zip</code> exportado,
          uma pasta com <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em] text-foreground">world.json</code> ou informe o caminho local.
        </DialogDescription>
      </DialogHeader>
      <ImportWorldForm/>
    </DialogContent>
  </Dialog>
}

function ImportWorldForm() {
  const [mode, setMode] = useState<ImportMode>('zip')
  return <div className="grid gap-4">
    <div role="tablist" aria-label="Origem da importação" className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-muted/50 p-1">
      <ModeTab active={mode === 'zip'} onClick={() => setMode('zip')} icon={<FileArchive className="size-3.5"/>}>Arquivo .zip</ModeTab>
      <ModeTab active={mode === 'directory'} onClick={() => setMode('directory')} icon={<FolderOpen className="size-3.5"/>}>Pasta</ModeTab>
      <ModeTab active={mode === 'path'} onClick={() => setMode('path')} icon={<FolderTree className="size-3.5"/>}>Caminho</ModeTab>
    </div>

    {mode === 'zip' && <ImportZipForm/>}
    {mode === 'directory' && <ImportDirectoryForm/>}
    {mode === 'path' && <ImportPathForm/>}
  </div>
}

function ModeTab({ active, onClick, icon, children }: { active: boolean; onClick: () => void; icon: ReactNode; children: ReactNode }) {
  return <button
    type="button"
    role="tab"
    aria-selected={active}
    onClick={onClick}
    className={cn(
      'flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
      active ? 'bg-surface text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
    )}
  >
    {icon}
    <span>{children}</span>
  </button>
}

function ImportZipForm() {
  const router = useRouter()
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!file || pending) {
      setError('Selecione um arquivo .zip para importar.')
      return
    }
    setPending(true)
    setError(null)
    try {
      const formData = new FormData()
      formData.append('mode', 'zip')
      formData.append('file', file)
      const response = await fetch('/api/worlds/import', { method: 'POST', body: formData })
      const payload = (await response.json().catch(() => null)) as { error?: string } | null
      if (!response.ok) {
        setError(payload?.error || 'Não foi possível importar o arquivo .zip.')
        return
      }
      router.push('/codex')
      router.refresh()
    } catch {
      setError('Não foi possível enviar o arquivo .zip para importação.')
    } finally {
      setPending(false)
    }
  }

  return <form onSubmit={handleSubmit} className="grid gap-4">
    <div className="grid gap-2">
      <Label htmlFor="world-zip-file">Pacote do mundo (.zip)</Label>
      <input
        ref={inputRef}
        id="world-zip-file"
        type="file"
        accept=".zip,application/zip"
        className="sr-only"
        onChange={(event) => {
          setFile(event.target.files?.[0] ?? null)
          setError(null)
        }}
      />
      <div className="flex items-center justify-between gap-3 rounded-md border border-dashed border-border bg-surface px-3.5 py-3">
        <div className="min-w-0 text-sm">
          {file
            ? <><p className="truncate font-medium text-foreground">{file.name}</p><p className="text-xs text-muted-foreground">{formatBytes(file.size)}</p></>
            : <p className="text-muted-foreground">Nenhum arquivo .zip selecionado.</p>}
        </div>
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => inputRef.current?.click()}>
          Selecionar .zip
        </Button>
      </div>
    </div>
    {error && <FormError>{error}</FormError>}
    <DialogFooter className="-mx-6 -mb-6 mt-1 px-6">
      <SubmitButton pending={pending} pendingLabel="Importando…">Importar e abrir</SubmitButton>
    </DialogFooter>
  </form>
}

function ImportDirectoryForm() {
  const router = useRouter()
  const [files, setFiles] = useState<File[]>([])
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.setAttribute('webkitdirectory', '')
    input.setAttribute('directory', '')
  }, [])

  const folderName = files[0]?.webkitRelativePath ? files[0].webkitRelativePath.split('/')[0] : null

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (files.length === 0 || pending) {
      setError('Selecione uma pasta com os arquivos do mundo.')
      return
    }
    setPending(true)
    setError(null)
    try {
      const formData = new FormData()
      formData.append('mode', 'directory')
      for (const file of files) {
        formData.append('files', file)
        formData.append('paths', file.webkitRelativePath || file.name)
      }
      const response = await fetch('/api/worlds/import', { method: 'POST', body: formData })
      const payload = (await response.json().catch(() => null)) as { error?: string } | null
      if (!response.ok) {
        setError(payload?.error || 'Não foi possível importar a pasta selecionada.')
        return
      }
      router.push('/codex')
      router.refresh()
    } catch {
      setError('Não foi possível enviar os arquivos da pasta selecionada.')
    } finally {
      setPending(false)
    }
  }

  return <form onSubmit={handleSubmit} className="grid gap-4">
    <div className="grid gap-2">
      <Label htmlFor="world-directory-picker">Pasta do mundo</Label>
      <input
        ref={inputRef}
        id="world-directory-picker"
        type="file"
        multiple
        className="sr-only"
        onChange={(event) => {
          setFiles(Array.from(event.target.files ?? []))
          setError(null)
        }}
      />
      <div className="flex items-center justify-between gap-3 rounded-md border border-dashed border-border bg-surface px-3.5 py-3">
        <div className="min-w-0 text-sm">
          {files.length > 0
            ? <><p className="truncate font-medium text-foreground">{folderName || 'Pasta selecionada'}</p><p className="text-xs text-muted-foreground">{files.length} arquivos selecionados</p></>
            : <p className="text-muted-foreground">Nenhuma pasta selecionada.</p>}
        </div>
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => inputRef.current?.click()}>
          Selecionar pasta
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">Selecione a pasta com world.json ou a pasta worlds de outro Canon Codex.</p>
    </div>
    {error && <FormError>{error}</FormError>}
    <DialogFooter className="-mx-6 -mb-6 mt-1 px-6">
      <SubmitButton pending={pending} pendingLabel="Importando…">Importar e abrir</SubmitButton>
    </DialogFooter>
  </form>
}

function ImportPathForm() {
  const [state, action, pending] = useActionState(importWorldAction, initialState)
  return <form action={action} className="grid gap-4">
    <div className="grid gap-2">
      <Label htmlFor="world-folder">Caminho da pasta</Label>
      <Input id="world-folder" name="folderPath" required autoFocus placeholder={'C:\\Dados\\meus-codex\\exemplo'}/>
      <p className="text-xs text-muted-foreground">No Explorador de Arquivos, use “Copiar como caminho” e cole aqui.</p>
    </div>
    {state.error && <FormError>{state.error}</FormError>}
    <DialogFooter className="-mx-6 -mb-6 mt-1 px-6">
      <SubmitButton pending={pending} pendingLabel="Carregando…">Importar e abrir</SubmitButton>
    </DialogFooter>
  </form>
}

export function FormError({ children }: { children: ReactNode }) {
  return <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{children}</p>
}

export function SubmitButton({ pending, pendingLabel, children }: { pending: boolean; pendingLabel: string; children: ReactNode }) {
  return <Button type="submit" disabled={pending} className="active:scale-[0.97]">
    {pending ? <><Loader2 className="animate-spin"/>{pendingLabel}</> : <>{children}<ArrowRight/></>}
  </Button>
}
