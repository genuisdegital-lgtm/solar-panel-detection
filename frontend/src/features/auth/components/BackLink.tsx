import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { paths } from '@/app/routes'

/** "العودة لتسجيل الدخول": arrow points to the inline start (right in RTL). */
export function BackLink({ children }: { children: React.ReactNode }) {
  return (
    <Link
      to={paths.login}
      className="mb-4 inline-flex w-fit items-center gap-2 rounded-sm text-body-strong text-primary outline-none hover:text-primary-hover focus-visible:shadow-focus"
    >
      <ArrowRight className="size-[18px] ltr:-scale-x-100" aria-hidden />
      {children}
    </Link>
  )
}
