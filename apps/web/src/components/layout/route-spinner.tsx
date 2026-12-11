import { Spinner } from '@/components/ui/spinner'
import { useT } from '@/i18n/use-t'

export function RouteSpinner() {
  const t = useT()
  return (
    <output
      className="flex min-h-64 items-center justify-center"
      aria-label={t('common.loading')}
    >
      <Spinner size="lg" />
    </output>
  )
}
