import { CloudUpload, ImageIcon, ScanLine, X, XCircle } from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { cssVar } from '@/design-system/tokens'
import { useMessages } from '@/lib/i18n'
import { formatBytes } from '@/lib/format'
import { cn } from '@/lib/utils'
import { uploadMessages } from '../upload-messages'

export interface SelectedImage {
  file: File
  previewUrl: string
}

interface ImageDropzoneProps {
  image: SelectedImage | null
  onSelect: (file: File) => void
  onRemove: () => void
  /** Validation message for the current or rejected file. */
  problem: string | null
  /** null = not uploading yet; 0–100 while the inspection is being created. */
  uploadProgress: number | null
  disabled?: boolean
}

/** Figma: "رفع صورة اللوح" card (dropzone radius 12, dashed border/strong) and the uploaded file row. */
export function ImageDropzone({ image, onSelect, onRemove, problem, uploadProgress, disabled }: ImageDropzoneProps) {
  const t = useMessages(uploadMessages)
  const browseRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [multiple, setMultiple] = useState(false)

  const take = (files: FileList | null) => {
    if (!files || files.length === 0) return
    setMultiple(files.length > 1)
    onSelect(files[0]!)
  }

  const onDrop = (event: DragEvent) => {
    event.preventDefault()
    setDragging(false)
    if (!disabled) take(event.dataTransfer.files)
  }

  const message = problem ?? (multiple ? t.upload.problems.multiple : null)

  return (
    <Card className="flex flex-col gap-4">
      <CardHeader title={t.upload.title} subtitle={t.upload.subtitle} />
      <div
        onDragOver={(e) => {
          e.preventDefault()
          if (!disabled) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex flex-col items-center gap-3 rounded-[12px] border-[1.5px] border-dashed px-6 py-8 text-center transition-colors',
          dragging ? 'border-primary bg-primary-soft' : problem ? 'border-danger bg-danger-soft/40' : 'border-border-strong bg-subtle',
        )}
      >
        <span className="grid size-12 place-items-center rounded-full bg-primary-soft text-primary" aria-hidden>
          <CloudUpload className="size-6" />
        </span>
        <p className="text-body-strong text-fg">{dragging ? t.upload.dropActive : t.upload.drop}</p>
        <p className="text-caption text-fg-muted">{t.upload.rules}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button icon={<ImageIcon />} onClick={() => browseRef.current?.click()} disabled={disabled}>
            {t.upload.browse}
          </Button>
          <Button variant="secondary" icon={<ScanLine />} onClick={() => cameraRef.current?.click()} disabled={disabled}>
            {t.upload.camera}
          </Button>
        </div>
        <input
          ref={browseRef}
          type="file"
          accept="image/jpeg,image/png"
          className="sr-only"
          tabIndex={-1}
          aria-label={t.upload.browse}
          onChange={(e) => {
            take(e.target.files)
            e.target.value = ''
          }}
        />
        <input
          ref={cameraRef}
          type="file"
          accept="image/jpeg,image/png"
          capture="environment"
          className="sr-only"
          tabIndex={-1}
          aria-label={t.upload.camera}
          onChange={(e) => {
            take(e.target.files)
            e.target.value = ''
          }}
        />
      </div>

      {message && (
        <p role="alert" className="flex items-center gap-1.5 text-caption text-danger">
          <XCircle className="size-3.5 shrink-0" aria-hidden />
          {message}
        </p>
      )}

      {image && (
        <div className="flex items-center gap-3 rounded-md border border-border p-3">
          <img src={image.previewUrl} alt="" className="size-10 shrink-0 rounded-[8px] object-cover" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-body-strong text-fg" dir="ltr">
                {image.file.name}
              </span>
              <span className={cn('shrink-0 text-caption', uploadProgress === 100 ? 'text-success' : 'text-fg-secondary')}>
                {uploadProgress === null
                  ? `${t.upload.ready} · ${formatBytes(image.file.size)}`
                  : uploadProgress >= 100
                    ? t.upload.uploaded
                    : t.upload.uploading(uploadProgress)}
              </span>
            </div>
            <Progress value={uploadProgress ?? 0} color={cssVar('status-success')} aria-label={t.upload.title} />
          </div>
          <button
            type="button"
            onClick={onRemove}
            disabled={disabled}
            aria-label={t.upload.remove}
            className="grid size-7 shrink-0 place-items-center rounded-sm text-fg-muted outline-none hover:text-danger focus-visible:shadow-focus disabled:opacity-45"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
    </Card>
  )
}
