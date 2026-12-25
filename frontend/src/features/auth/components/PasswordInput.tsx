import { Eye, EyeOff, Lock } from 'lucide-react'
import { useState } from 'react'
import { Input, type InputProps } from '@/components/ui/input'
import { useMessages } from '@/lib/i18n'
import { authMessages } from '../auth-messages'

/** Password field with the Figma lock icon and a show/hide toggle (screen 08). */
export function PasswordInput(props: Omit<InputProps, 'type' | 'icon' | 'endAdornment'>) {
  const t = useMessages(authMessages)
  const [visible, setVisible] = useState(false)
  return (
    <Input
      {...props}
      type={visible ? 'text' : 'password'}
      dir="ltr"
      icon={<Lock />}
      endAdornment={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? t.login.hidePassword : t.login.showPassword}
          aria-pressed={visible}
          className="grid size-6 place-items-center rounded-sm text-fg-muted outline-none hover:text-fg-secondary focus-visible:shadow-focus [&_svg]:size-[18px]"
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      }
    />
  )
}
