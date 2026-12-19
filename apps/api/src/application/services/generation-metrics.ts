import { AsyncLocalStorage } from 'node:async_hooks';
import { Logger } from '@nestjs/common';
import { isGenerationCancelled } from './generation-cancellation';
import { currentRequestId } from './request-correlation';

export const GENERATION_METRICS_EVENT = 'generation.metrics';

export type GenerationMetricsKind =
  | 'artist_mix'
  | 'genre_mix'
  | 'discover_artist'
  | 'discover_track'
  | 'ai_generation'
  | 'ai_refinement';

export type MeteredProvider = 'spotify' | 'lastfm';

type ProviderCounters = {
  requests: number;
  retries: number;
  cacheHits: number;
  cacheMisses: number;
  errors: Record<string, number>;
};

type ProviderMetrics = Record<MeteredProvider, ProviderCounters>;

const UNKNOWN_ERROR_CODE = 'UNKNOWN';
const ERROR_CODE_PATTERN = /^[A-Z][A-Z0-9_]{0,63}$/;

const logger = new Logger('GenerationMetrics');
const scope = new AsyncLocalStorage<ProviderMetrics>();

export async function measureGeneration<T>(
  kind: GenerationMetricsKind,
  run: () => Promise<T>,
  failureCodeOf: (result: T) => string | null = () => null,
): Promise<T> {
  if (scope.getStore()) {
    return run();
  }

  const providers: ProviderMetrics = {
    spotify: emptyCounters(),
    lastfm: emptyCounters(),
  };
  const startedAt = Date.now();
  const emit = (errorCode: string | null) => {
    const outcome = generationOutcome(errorCode);
    logger.log(
      JSON.stringify({
        event: GENERATION_METRICS_EVENT,
        requestId: currentRequestId(),
        kind,
        outcome,
        ...(outcome === 'failure' && errorCode !== null
          ? { errorCode: safeErrorCode(errorCode) }
          : {}),
        durationMs: Math.max(0, Date.now() - startedAt),
        ...providers,
      }),
    );
  };

  let result: T;
  try {
    result = await scope.run(providers, run);
  } catch (error) {
    emit(errorCodeOf(error));
    throw error;
  }

  emit(failureCodeOf(result));
  return result;
}

function generationOutcome(
  errorCode: string | null,
): 'success' | 'failure' | 'cancelled' {
  if (isGenerationCancelled()) {
    return 'cancelled';
  }
  return errorCode === null ? 'success' : 'failure';
}

export function recordProviderRequest(provider: MeteredProvider): void {
  const counters = scope.getStore()?.[provider];
  if (counters) {
    counters.requests += 1;
  }
}

export function recordProviderRetry(provider: MeteredProvider): void {
  const counters = scope.getStore()?.[provider];
  if (counters) {
    counters.retries += 1;
  }
}

export function recordProviderError(
  provider: MeteredProvider,
  category: string,
): void {
  const counters = scope.getStore()?.[provider];
  if (counters) {
    counters.errors[category] = (counters.errors[category] ?? 0) + 1;
  }
}

export function recordCacheLookup(
  provider: MeteredProvider,
  cached: unknown,
): void {
  const counters = scope.getStore()?.[provider];
  if (!counters) {
    return;
  }
  if (cached === null || cached === undefined) {
    counters.cacheMisses += 1;
  } else {
    counters.cacheHits += 1;
  }
}

function emptyCounters(): ProviderCounters {
  return { requests: 0, retries: 0, cacheHits: 0, cacheMisses: 0, errors: {} };
}

function errorCodeOf(error: unknown): string {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  return typeof code === 'string' ? code : UNKNOWN_ERROR_CODE;
}

function safeErrorCode(code: string): string {
  return ERROR_CODE_PATTERN.test(code) ? code : UNKNOWN_ERROR_CODE;
}
