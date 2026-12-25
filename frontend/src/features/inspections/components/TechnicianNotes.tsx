import { Save } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/toast'
import { useMessages } from '@/lib/i18n'
import { useSaveNotes } from '@/services/queries'
import { inspectionMessages } from '../inspection-messages'

/** Figma: "ملاحظات الفني" textarea under the recommendations. Saved explicitly with a button. */
export function TechnicianNotes({ inspectionId, initial }: { inspectionId: string; initial: string }) {
  const t = useMessages(inspectionMessages)
  const [value, setValue] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const save = useSaveNotes(inspectionId)
  const dirty = value !== saved

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="technician-notes" className="text-body-strong text-fg">
        {t.notes.title}
      </label>
      <Textarea
        id="technician-notes"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={t.notes.placeholder}
        rows={4}
        maxLength={2000}
      />
      <div className="flex justify-end">
        <Button
          variant="secondary"
          size="sm"
          icon={<Save />}
          disabled={!dirty}
          loading={save.isPending}
          onClick={() =>
            save.mutate(value, {
              onSuccess: () => {
                setSaved(value)
                toast('success', t.notes.saved)
              },
              onError: (error) => toast('error', t.loadError, error.message),
            })
          }
        >
          {t.notes.save}
        </Button>
      </div>
    </div>
  )
}
