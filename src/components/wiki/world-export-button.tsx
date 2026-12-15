'use client'

import { useState, type ComponentProps } from 'react'
import { Download, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { slugify } from '@/lib/slugify'

function extractFilename(header: string | null, fallbackName: string): string {
  if (header) {
    const match = /filename="([^"]+)"/i.exec(header)
    if (match?.[1]) return match[1]
  }
  const base = slugify(fallbackName) || 'codex'
  return `${base}.zip`
}

export function WorldExportButton({
  worldId,
  worldName,
  children,
  variant = 'ghost',
  size = 'icon',
  ...props
}: {
  worldId: string
  worldName: string
} & Omit<ComponentProps<typeof Button>, 'onClick' | 'disabled'>) {
  const [exporting, setExporting] = useState(false)

  async function handleExport() {
    if (exporting) return
    setExporting(true)
    try {
      const response = await fetch(`/api/worlds/${worldId}/export`)
      if (!response.ok) {
        const message = (await response.text()).trim() || 'Não foi possível exportar este Codex.'
        toast.error(message)
        return
      }
      const blob = await response.blob()
      const filename = extractFilename(response.headers.get('Content-Disposition'), worldName)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
    } catch {
      toast.error('Não foi possível exportar este Codex.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={exporting}
      onClick={handleExport}
      aria-label={children ? undefined : `Exportar ${worldName}`}
      title={children ? undefined : 'Exportar (.zip)'}
      {...props}
    >
      {exporting ? <Loader2 className="animate-spin"/> : <Download/>}
      {children}
    </Button>
  )
}
