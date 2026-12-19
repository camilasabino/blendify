import axios, {
  AxiosError,
  AxiosInstance,
  AxiosHeaders,
  InternalAxiosRequestConfig,
} from 'axios';
import { Logger } from '@nestjs/common';
import type { SpotifyWaitSource } from '@melofuse/contracts';
import {
  throwIfGenerationCancelled,
  unlessCancelled,
} from '@/application/services/generation-cancellation';

type RateLimitedConfig = InternalAxiosRequestConfig & {
  __releaseRateGate?: () => void;
};

/** Minimum gap between successful Spotify calls (Dev Mode budget). */
const MIN_GAP_MS = 400;
const MAX_PLAUSIBLE_RETRY_AFTER_SECONDS = 48 * 3600;
const DEFAULT_RETRY_AFTER_SECONDS = 20;
const HTTP_DATE_PATTERN =
  /^[A-Za-z]{3}, \d{2} [A-Za-z]{3} \d{4} \d{2}:\d{2}:\d{2} GMT$/;

let quotaBlockedUntil = 0;
let lastQuotaReason: string | undefined;
let quotaWaitSource: SpotifyWaitSource = 'melofuse';

export type SpotifyWait = {
  seconds: number | null;
  source: SpotifyWaitSource | null;
};

const localWaits = new WeakMap<AxiosError, SpotifyWait>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function readSpotifyRetryAfterSeconds(
  error: AxiosError,
  nowMs: number = Date.now(),
): number | null {
  const headers = error.response?.headers;
  const raw: unknown =
    headers && typeof headers === 'object' && 'retry-after' in headers
      ? (headers as Record<string, unknown>)['retry-after']
      : undefined;
  const headerCandidate: unknown = Array.isArray(raw) ? raw[0] : raw;
  const header =
    typeof headerCandidate === 'string' || typeof headerCandidate === 'number'
      ? String(headerCandidate).trim()
      : '';
  const seconds = /^\d+(?:\.\d+)?$/.test(header)
    ? Math.ceil(Number(header))
    : secondsUntilHttpDate(header, nowMs);
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) {
    return null;
  }
  return Math.min(seconds, MAX_PLAUSIBLE_RETRY_AFTER_SECONDS);
}

function secondsUntilHttpDate(header: string, nowMs: number): number | null {
  if (!HTTP_DATE_PATTERN.test(header)) {
    return null;
  }
  const at = Date.parse(header);
  return Number.isNaN(at) ? null : Math.ceil((at - nowMs) / 1000);
}

function readQuotaReason(error: AxiosError): string | undefined {
  const data = error.response?.data as
    { error?: { reason?: string } } | undefined;
  return data?.error?.reason;
}

function synthetic429(
  config: InternalAxiosRequestConfig,
  wait: { seconds: number; source: SpotifyWaitSource },
): AxiosError {
  const error = new AxiosError(
    'Too many requests',
    'ERR_SPOTIFY_COOLDOWN',
    config,
    undefined,
    {
      status: 429,
      statusText: 'Too Many Requests',
      data: {
        error: {
          status: 429,
          message: 'Too many requests',
          reason: lastQuotaReason ?? 'QUOTA_EXCEEDED',
        },
      },
      headers: AxiosHeaders.from({ 'retry-after': String(wait.seconds) }),
      config,
    },
  );
  localWaits.set(error, wait);
  return error;
}

function blockedRejection(
  config: InternalAxiosRequestConfig,
  logger?: Logger,
): AxiosError {
  const seconds = Math.max(
    1,
    Math.ceil((quotaBlockedUntil - Date.now()) / 1000),
  );
  logger?.warn(`Spotify blocked ${seconds}s — failing fast`);
  return synthetic429(config, { seconds, source: quotaWaitSource });
}

export function isLocalSpotifyRejection(error: unknown): boolean {
  return axios.isAxiosError(error) && localWaits.has(error);
}

/** True while Spotify has told us to wait (Retry-After window). */
export function isSpotifyQuotaBlocked(): boolean {
  return Date.now() < quotaBlockedUntil;
}

export function getSpotifyQuotaRetryAfterSeconds(): number | null {
  if (!isSpotifyQuotaBlocked()) {
    return null;
  }
  return Math.max(1, Math.ceil((quotaBlockedUntil - Date.now()) / 1000));
}

export function getSpotifyQuotaReason(): string | undefined {
  return lastQuotaReason;
}

export function getSpotifyQuotaWaitSource(): SpotifyWaitSource {
  return quotaWaitSource;
}

export function readSpotifyWait(error: AxiosError): SpotifyWait {
  const local = localWaits.get(error);
  if (local) {
    return local;
  }
  if (error.response?.status !== 429) {
    return { seconds: null, source: null };
  }
  const provided = readSpotifyRetryAfterSeconds(error);
  if (provided !== null) {
    return { seconds: provided, source: 'spotify' };
  }
  return {
    seconds: getSpotifyQuotaRetryAfterSeconds(),
    source: isSpotifyQuotaBlocked() ? 'melofuse' : null,
  };
}

/** For tests only. */
export function __resetSpotifyRateLimitForTests(): void {
  quotaBlockedUntil = 0;
  lastQuotaReason = undefined;
  quotaWaitSource = 'melofuse';
}

export function armSpotifyQuotaCooldown(
  error: AxiosError,
  logger?: Logger,
): void {
  const provided = readSpotifyRetryAfterSeconds(error);
  const retrySec = provided ?? DEFAULT_RETRY_AFTER_SECONDS;
  const reason = readQuotaReason(error) ?? 'rate_limit';
  lastQuotaReason = reason;
  quotaWaitSource = provided === null ? 'melofuse' : 'spotify';
  quotaBlockedUntil = Date.now() + retrySec * 1000;
  logger?.warn(
    `Spotify 429 (${reason}) wait=${retrySec}s source=${quotaWaitSource} — no auto-retry`,
  );
}

export function attachSpotifyRateLimit(
  api: AxiosInstance,
  logger?: Logger,
): void {
  let mutex: Promise<void> = Promise.resolve();
  let nextSlot = 0;

  api.interceptors.request.use(async (config) => {
    const cfg = config as RateLimitedConfig;
    throwIfGenerationCancelled();

    // Honor Spotify's Retry-After fully — never probe again until it expires.
    if (isSpotifyQuotaBlocked()) {
      throw blockedRejection(cfg, logger);
    }

    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });

    const previous = mutex;
    mutex = previous.then(() => gate).catch(() => gate);
    try {
      await unlessCancelled(previous.catch(() => undefined));

      if (isSpotifyQuotaBlocked()) {
        throw blockedRejection(cfg, logger);
      }

      const wait = Math.max(0, nextSlot - Date.now());
      if (wait > 0) {
        await unlessCancelled(sleep(wait));
      }
    } catch (error) {
      release();
      throw error;
    }

    cfg.__releaseRateGate = release;
    return cfg;
  });

  api.interceptors.response.use(
    (response) => {
      nextSlot = Date.now() + MIN_GAP_MS;
      const cfg = response.config as RateLimitedConfig;
      cfg.__releaseRateGate?.();
      cfg.__releaseRateGate = undefined;
      return response;
    },
    (error: unknown) => {
      if (!axios.isAxiosError(error) || !error.config) {
        return Promise.reject(
          error instanceof Error ? error : new Error(String(error)),
        );
      }
      if (isLocalSpotifyRejection(error)) {
        return Promise.reject(error);
      }

      const cfg = error.config as RateLimitedConfig;
      const status = error.response?.status;

      if (status === 429) {
        armSpotifyQuotaCooldown(error, logger);
      } else {
        nextSlot = Date.now() + MIN_GAP_MS;
      }

      cfg.__releaseRateGate?.();
      cfg.__releaseRateGate = undefined;
      return Promise.reject(error);
    },
  );
}
