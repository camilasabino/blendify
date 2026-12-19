import { AsyncLocalStorage } from 'node:async_hooks';
import { Logger } from '@nestjs/common';
import type { ArtistRejectionCause } from '@/domain/artist/artist-name-match';
import { isGenerationCancelled } from './generation-cancellation';
import type { Track } from '@/domain/track/track.entity';
import {
  GenerationSpend,
  type CatalogYield,
  type DeliveredTrack,
  type FallbackName,
  type SpotifyCall,
  type SpotifyOperation,
} from './generation-spend';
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

export type TrackResolutionOutcome =
  | 'resolved'
  | 'no_results'
  | 'artist_mismatch'
  | 'artist_script_mismatch'
  | 'artist_id_mismatch'
  | 'homonyms'
  | 'title_mismatch'
  | 'unreadable_results'
  | 'provider_error';

type ResolutionOutcomes = {
  artist: 'resolved' | ArtistRejectionCause;
  track: TrackResolutionOutcome;
};

export type ResolutionSubject = keyof ResolutionOutcomes;

type ProviderCounters = {
  requests: number;
  retries: number;
  cacheHits: number;
  cacheMisses: number;
  errors: Record<string, number>;
};

type ProviderMetrics = Record<MeteredProvider, ProviderCounters>;

type Resolutions = {
  [S in ResolutionSubject]: Partial<Record<ResolutionOutcomes[S], number>>;
};

type GenerationCounters = {
  providers: ProviderMetrics;
  resolutions: Resolutions;
  spend: GenerationSpend;
  delivered: DeliveredTrack[];
};

const UNKNOWN_ERROR_CODE = 'UNKNOWN';
const ERROR_CODE_PATTERN = /^[A-Z][A-Z0-9_]{0,63}$/;

const logger = new Logger('GenerationMetrics');
const scope = new AsyncLocalStorage<GenerationCounters>();
const currentFallback = new AsyncLocalStorage<FallbackName>();
const currentCall = new AsyncLocalStorage<SpotifyCall>();
const capturedCall = new AsyncLocalStorage<{ call?: SpotifyCall }>();

export async function measureGeneration<T>(
  kind: GenerationMetricsKind,
  run: () => Promise<T>,
  failureCodeOf: (result: T) => string | null = () => null,
): Promise<T> {
  if (scope.getStore()) {
    return run();
  }

  const counters: GenerationCounters = {
    providers: { spotify: emptyCounters(), lastfm: emptyCounters() },
    resolutions: { artist: {}, track: {} },
    spend: new GenerationSpend(),
    delivered: [],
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
        ...measurements(counters, outcome === 'success'),
      }),
    );
  };

  let result: T;
  try {
    result = await scope.run(counters, run);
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

export function asFallback<T>(
  name: FallbackName | undefined,
  run: () => Promise<T>,
): Promise<T> {
  return name ? currentFallback.run(name, run) : run();
}

export function startSpotifyCall(operation: SpotifyOperation) {
  const spend = scope.getStore()?.spend;
  const call = spend?.startCall(operation, currentFallback.getStore() ?? null);
  const capture = capturedCall.getStore();
  if (capture) {
    capture.call = call;
  }

  return {
    run: <T>(task: () => Promise<T>): Promise<T> =>
      call ? currentCall.run(call, task) : task(),
    addSource: (source: CatalogYield): void => {
      if (call) {
        spend?.addSource(source, call);
      }
    },
  };
}

export async function captureSpotifyCall<T>(run: () => Promise<T>): Promise<{
  value: T;
  requested: boolean;
  addSource: (source: CatalogYield) => void;
}> {
  const capture: { call?: SpotifyCall } = {};
  const value = await capturedCall.run(capture, run);
  const requested = (capture.call?.requests ?? 0) > 0;

  return {
    value,
    requested,
    addSource: (source) =>
      scope
        .getStore()
        ?.spend.addSource(source, requested ? (capture.call ?? null) : null),
  };
}

export function recordCachedSource(source: CatalogYield): void {
  scope.getStore()?.spend.addSource(source, null);
}

export function recordDeliveredTracks(tracks: readonly Track[]): void {
  const counters = scope.getStore();
  if (counters) {
    counters.delivered = tracks.map((track) => ({
      trackId: track.id.getValue(),
      artistIds: [
        track.artistId.getValue(),
        ...track.artists.flatMap((artist) => artist.id ?? []),
      ],
    }));
  }
}

export function recordResolution<S extends ResolutionSubject>(
  subject: S,
  outcome: ResolutionOutcomes[S],
): void {
  const outcomes: Partial<Record<string, number>> | undefined =
    scope.getStore()?.resolutions[subject];
  if (outcomes) {
    outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
  }
}

export function recordProviderRequest(provider: MeteredProvider): void {
  const counters = scope.getStore();
  if (!counters) {
    return;
  }
  counters.providers[provider].requests += 1;

  if (provider === 'spotify') {
    const call = currentCall.getStore();
    if (call) {
      call.requests += 1;
    }
    return;
  }
  const fallback = currentFallback.getStore();
  if (fallback) {
    counters.spend.countLastfmFallbackRequest(fallback);
  }
}

export function recordProviderRetry(provider: MeteredProvider): void {
  const counters = scope.getStore()?.providers[provider];
  if (counters) {
    counters.retries += 1;
  }
}

export function recordProviderError(
  provider: MeteredProvider,
  category: string,
): void {
  const counters = scope.getStore()?.providers[provider];
  if (counters) {
    counters.errors[category] = (counters.errors[category] ?? 0) + 1;
  }
}

export function recordCacheLookup(
  provider: MeteredProvider,
  cached: unknown,
  operation?: SpotifyOperation,
): void {
  const store = scope.getStore();
  if (!store) {
    return;
  }
  const hit = cached !== null && cached !== undefined;
  store.providers[provider][hit ? 'cacheHits' : 'cacheMisses'] += 1;
  if (operation) {
    store.spend.countCacheLookup(operation, hit);
  }
}

function measurements(counters: GenerationCounters, succeeded: boolean) {
  const delivered = succeeded ? counters.delivered : [];
  const { operations, fallbacks } = counters.spend.report(delivered);

  return {
    spotify: { ...counters.providers.spotify, operations },
    lastfm: counters.providers.lastfm,
    resolutions: counters.resolutions,
    fallbacks,
    tracksDelivered: delivered.length,
  };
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
