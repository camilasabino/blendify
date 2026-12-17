import { isModuleLoadError } from './module-load-error'

export type RecoveryVariant =
  | 'update'
  | 'updateBusy'
  | 'offline'
  | 'unexpected'
  | 'fatal'

export type RecoveryContext = Readonly<{
  runBusy: boolean
  online: boolean
  scope: 'route' | 'root'
}>

export function recoveryVariantOf(
  error: unknown,
  { runBusy, online, scope }: RecoveryContext,
): RecoveryVariant {
  if (!isModuleLoadError(error)) {
    return scope === 'root' ? 'fatal' : 'unexpected'
  }
  if (!online) {
    return 'offline'
  }
  return runBusy ? 'updateBusy' : 'update'
}
