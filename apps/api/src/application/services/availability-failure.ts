import type { AvailabilityError } from '@melofuse/contracts';
import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import { InvalidProviderResponseError } from '@/domain/errors/invalid-provider-response.error';
import { SpotifyProviderError } from '@/domain/errors/spotify-provider.error';
import { SpotifyReauthRequiredError } from '@/domain/errors/spotify-reauth-required.error';

export function classifyAvailabilityFailure(error: unknown): AvailabilityError {
  if (error instanceof SpotifyReauthRequiredError) {
    return { category: 'authentication' };
  }
  if (
    error instanceof BusinessRuleError &&
    (error.code === 'SPOTIFY_RATE_LIMITED' ||
      error.code === 'SPOTIFY_QUOTA_EXCEEDED')
  ) {
    const seconds = error.details?.retryAfterSeconds;
    return {
      category: 'rate_limit',
      ...(typeof seconds === 'number' && seconds > 0
        ? { retryAfterSeconds: Math.ceil(seconds) }
        : {}),
    };
  }
  if (error instanceof InvalidProviderResponseError) {
    return { category: 'invalid_response' };
  }
  if (error instanceof SpotifyProviderError) {
    if (
      error.code === 'SPOTIFY_PERMISSION_DENIED' ||
      error.failure.category === 'forbidden'
    ) {
      return { category: 'forbidden' };
    }
    if (error.failure.category === 'timeout') {
      return { category: 'timeout' };
    }
    if (error.failure.category === 'network') {
      return { category: 'network' };
    }
    if (error.failure.category === 'upstream_error') {
      return { category: 'unavailable' };
    }
    return { category: 'invalid_response' };
  }
  return { category: 'network' };
}

export function stopsRemoteChecks(error: AvailabilityError): boolean {
  return error.category === 'authentication' || error.category === 'rate_limit';
}
