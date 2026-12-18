import axios from 'axios';
import {
  DiscoveryProviderError,
  type DiscoveryFailureCategory,
} from '@/domain/errors/discovery-provider.error';

const AUTHENTICATION_CODES = new Set([4, 9, 10, 13, 14, 15, 26, 33]);
// Last.fm itself states that the key or its account is refused: invalid key,
// suspended key, Pro required.
const CREDENTIAL_REJECTION_CODES = new Set([10, 26, 33]);
const RATE_LIMIT_CODE = 29;
const TRANSIENT_PROVIDER_CODES = new Set([8, 11, 16]);
const QUERY_MISS_CODE = 6;
const MISS_OPERATIONS = new Set([
  'artist.getSimilar',
  'track.getSimilar',
  'artist.getTopTracks',
  'artist.getTopTags',
]);
const TIMEOUT_CODES = new Set(['ECONNABORTED', 'ETIMEDOUT']);
const NETWORK_CODES = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EPIPE',
  'ERR_NETWORK',
]);

export type LastFmBodyDecision =
  | { kind: 'ok' }
  | { kind: 'miss' }
  | { kind: 'failure'; error: DiscoveryProviderError };

export function decideLastFmBody(
  operation: string,
  httpStatus: number,
  data: unknown,
): LastFmBodyDecision {
  if (!isRecord(data)) {
    return {
      kind: 'failure',
      error: failure(operation, httpStatus, null, 'invalid_response', false),
    };
  }

  if ('error' in data && numericCode(data.error) === null) {
    return {
      kind: 'failure',
      error: failure(operation, httpStatus, null, 'invalid_response', false),
    };
  }

  const code = numericCode(data.error);
  if (code === null) {
    return { kind: 'ok' };
  }
  if (isQueryMiss(operation, httpStatus, code)) {
    return { kind: 'miss' };
  }
  return { kind: 'failure', error: classifyKnown(operation, httpStatus, code) };
}

export function classifyLastFmTransport(
  operation: string,
  error: unknown,
): DiscoveryProviderError {
  if (!axios.isAxiosError(error) || error.code === 'ERR_CANCELED') {
    return failure(operation, null, null, 'invalid_response', false);
  }

  const status = error.response?.status ?? null;
  const code = numericCode(
    isRecord(error.response?.data) ? error.response.data.error : undefined,
  );
  if (status === null) {
    const timedOut = TIMEOUT_CODES.has(error.code ?? '');
    return failure(
      operation,
      null,
      code,
      timedOut ? 'timeout' : 'network',
      timedOut || !error.code || NETWORK_CODES.has(error.code),
    );
  }
  return classifyKnown(operation, status, code);
}

function classifyKnown(
  operation: string,
  httpStatus: number | null,
  code: number | null,
): DiscoveryProviderError {
  if (code !== null && CREDENTIAL_REJECTION_CODES.has(code)) {
    return failure(operation, httpStatus, code, 'credentials_rejected', false);
  }
  if (httpStatus === 429 || code === RATE_LIMIT_CODE) {
    return failure(operation, httpStatus, code, 'rate_limited', false);
  }
  // Refused, but not said to be the credentials: a proxy or a block can answer
  // this too, so it proves nothing about the key or the authorization.
  if (httpStatus === 401 || httpStatus === 403) {
    return failure(operation, httpStatus, code, 'access_denied', false);
  }
  if (code !== null && AUTHENTICATION_CODES.has(code)) {
    return failure(operation, httpStatus, code, 'authentication', false);
  }
  if (code !== null && TRANSIENT_PROVIDER_CODES.has(code)) {
    return failure(operation, httpStatus, code, 'provider_server', true);
  }
  if (httpStatus !== null && httpStatus >= 500 && httpStatus <= 599) {
    return failure(operation, httpStatus, code, 'provider_server', true);
  }
  return failure(operation, httpStatus, code, 'invalid_response', false);
}

// HTTP 200 error 6 means the artist or track was not found. track.getSimilar
// also uses HTTP 200 error 4 for a title it will not resolve; callers try the
// next title variant. The same code on a non-2xx response is an access denial.
// Error 33 is Last.fm Pro required and is never a miss.
function isQueryMiss(
  operation: string,
  httpStatus: number,
  code: number,
): boolean {
  if (httpStatus < 200 || httpStatus >= 300) {
    return false;
  }
  if (!MISS_OPERATIONS.has(operation)) {
    return false;
  }
  if (code === QUERY_MISS_CODE) {
    return true;
  }
  return operation === 'track.getSimilar' && code === 4;
}

function failure(
  operation: string,
  httpStatus: number | null,
  lastFmErrorCode: number | null,
  category: DiscoveryFailureCategory,
  retryable: boolean,
): DiscoveryProviderError {
  return new DiscoveryProviderError({
    operation,
    httpStatus,
    lastFmErrorCode,
    category,
    retryable,
  });
}

function numericCode(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) ? value : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** `Retry-After` in milliseconds, from seconds or an HTTP date. */
export function retryAfterMs(headers: unknown, now: number): number | null {
  const raw = isRecord(headers) ? headers['retry-after'] : undefined;
  if (typeof raw !== 'string' || !raw.trim()) {
    return null;
  }
  const seconds = Number(raw.trim());
  const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(raw) - now;
  return Number.isFinite(ms) && ms > 0 ? ms : null;
}
