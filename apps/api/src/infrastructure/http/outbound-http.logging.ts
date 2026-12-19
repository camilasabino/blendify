import axios, {
  AxiosError,
  AxiosInstance,
  AxiosResponse,
  CreateAxiosDefaults,
  InternalAxiosRequestConfig,
} from 'axios';
import { Logger } from '@nestjs/common';
import { currentRequestId } from '@/application/services/request-correlation';
import { GenerationCancelledError } from '@/domain/errors/generation-cancelled.error';

const logger = new Logger('OutboundHttp');

type TimedConfig = InternalAxiosRequestConfig & {
  __outboundStartedAt?: number;
};

const OPERATIONAL_QUERY_KEYS = new Set([
  'method',
  'type',
  'limit',
  'offset',
  'market',
  'format',
  'autocorrect',
  'fields',
  'additional_types',
  'include_groups',
  'page',
]);

const STATIC_PATH_SEGMENT = /^(?:v\d+|v?\d+(?:\.\d+)+|[a-z]+(?:[._-][a-z]+)*)$/;
const REDACTED_PATH_SEGMENT = ':id';
const REDACTED_QUERY_VALUE = '***';
const UNPARSEABLE_URL = 'unparseable-url';

// Outbound calls are logged as method, shape of the URL, status, timing and
// request id. Request and response bodies are never logged, so provider
// content, tokens and codes cannot reach the logs through this path.
export function contentFreeOutboundUrl(rawUrl: string): string {
  try {
    const url = new URL(rawUrl);
    url.pathname = url.pathname
      .split('/')
      .map((segment) =>
        segment === '' || STATIC_PATH_SEGMENT.test(segment)
          ? segment
          : REDACTED_PATH_SEGMENT,
      )
      .join('/');
    for (const key of [...url.searchParams.keys()]) {
      if (!OPERATIONAL_QUERY_KEYS.has(key)) {
        url.searchParams.set(key, REDACTED_QUERY_VALUE);
      }
    }
    return url.toString();
  } catch {
    return UNPARSEABLE_URL;
  }
}

export function resolveOutboundUrl(config: InternalAxiosRequestConfig): string {
  const base = config.baseURL ?? '';
  const path = config.url ?? '';
  const combined = (() => {
    if (!path) {
      return base;
    }
    if (/^https?:\/\//i.test(path)) {
      return path;
    }
    if (!base) {
      return path;
    }
    return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
  })();

  try {
    const url = new URL(combined);
    const params = config.params as Record<string, unknown> | undefined;
    if (params && typeof params === 'object' && !Array.isArray(params)) {
      for (const [key, value] of Object.entries(params)) {
        if (
          typeof value === 'string' ||
          typeof value === 'number' ||
          typeof value === 'boolean'
        ) {
          url.searchParams.set(key, String(value));
        }
      }
    }
    return url.toString();
  } catch {
    return combined;
  }
}

export function buildOutboundHttpLog(input: {
  method: string;
  url: string;
  status: string | number;
  durationMs: number;
}): Record<string, unknown> {
  return {
    type: 'outbound_http',
    method: input.method,
    url: input.url,
    status: input.status,
    durationMs: input.durationMs,
    requestId: currentRequestId(),
  };
}

function logOutbound(
  config: InternalAxiosRequestConfig | undefined,
  status: string | number,
): void {
  if (!config) {
    return;
  }
  const startedAt = (config as TimedConfig).__outboundStartedAt ?? Date.now();
  const line = JSON.stringify(
    buildOutboundHttpLog({
      method: (config.method ?? 'GET').toUpperCase(),
      url: contentFreeOutboundUrl(resolveOutboundUrl(config)),
      status,
      durationMs: Math.max(0, Date.now() - startedAt),
    }),
  );

  const failed =
    (typeof status === 'number' && status >= 400) ||
    (typeof status === 'string' && status !== 'OK');
  if (failed) {
    logger.warn(line);
    return;
  }
  logger.log(line);
}

export function attachOutboundHttpLogging(client: AxiosInstance): void {
  client.interceptors.request.use((config) => {
    const timed = config as TimedConfig;
    timed.__outboundStartedAt = Date.now();
    return timed;
  });

  client.interceptors.response.use(
    (response: AxiosResponse) => {
      logOutbound(response.config, response.status);
      return response;
    },
    (error: unknown) => {
      if (axios.isAxiosError(error)) {
        const ax = error as AxiosError;
        logOutbound(ax.config, ax.response?.status ?? ax.code ?? 'ERROR');
        return Promise.reject(error);
      }
      if (error instanceof GenerationCancelledError) {
        return Promise.reject(error);
      }
      logger.warn(
        JSON.stringify(
          buildOutboundHttpLog({
            method: 'HTTP',
            url: 'unknown',
            status: 'ERROR',
            durationMs: 0,
          }),
        ),
      );
      return Promise.reject(
        error instanceof Error ? error : new Error(String(error)),
      );
    },
  );
}

export function createOutboundHttp(
  config?: CreateAxiosDefaults,
): AxiosInstance {
  const client = axios.create(config);
  attachOutboundHttpLogging(client);
  return client;
}
