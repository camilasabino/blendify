import { DiscoveryProviderError } from '@/domain/errors/discovery-provider.error';

export function discoveryFailureLog(
  event: string,
  error: unknown,
  extra: Record<string, string | number | boolean | null> = {},
): string {
  return JSON.stringify({
    event,
    ...(error instanceof DiscoveryProviderError
      ? error.toLogFields()
      : { provider: 'lastfm' }),
    ...extra,
  });
}
