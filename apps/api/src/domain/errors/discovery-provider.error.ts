export const DISCOVERY_FAILURE_CATEGORIES = [
  'authentication',
  'rate_limited',
  'timeout',
  'network',
  'provider_server',
  'invalid_response',
  'credentials_rejected',
  'access_denied',
  'quota_unavailable',
  'disabled',
] as const;

export type DiscoveryFailureCategory =
  (typeof DISCOVERY_FAILURE_CATEGORIES)[number];

const HALT_CODES = {
  rate_limited: 'DISCOVERY_RATE_LIMITED',
  credentials_rejected: 'DISCOVERY_UNAVAILABLE',
  access_denied: 'DISCOVERY_UNAVAILABLE',
  quota_unavailable: 'DISCOVERY_UNAVAILABLE',
  disabled: 'DISCOVERY_UNAVAILABLE',
} as const satisfies Partial<Record<DiscoveryFailureCategory, string>>;

type DiscoveryHaltCategory = keyof typeof HALT_CODES;

function isHaltCategory(
  category: DiscoveryFailureCategory,
): category is DiscoveryHaltCategory {
  return Object.hasOwn(HALT_CODES, category);
}

export class DiscoveryProviderError extends Error {
  readonly provider = 'lastfm' as const;
  readonly operation: string;
  readonly httpStatus: number | null;
  readonly lastFmErrorCode: number | null;
  readonly category: DiscoveryFailureCategory;
  readonly retryable: boolean;
  readonly retryAfterSeconds: number | null;

  constructor(fields: {
    operation: string;
    httpStatus: number | null;
    lastFmErrorCode: number | null;
    category: DiscoveryFailureCategory;
    retryable: boolean;
    retryAfterSeconds?: number | null;
  }) {
    super(`Last.fm ${fields.operation} failed (${fields.category})`);
    this.name = 'DiscoveryProviderError';
    this.operation = fields.operation;
    this.httpStatus = fields.httpStatus;
    this.lastFmErrorCode = fields.lastFmErrorCode;
    this.category = fields.category;
    this.retryable = fields.retryable;
    this.retryAfterSeconds = fields.retryAfterSeconds ?? null;
  }

  get code(): string | undefined {
    return isHaltCategory(this.category)
      ? HALT_CODES[this.category]
      : undefined;
  }

  toLogFields(): {
    provider: 'lastfm';
    operation: string;
    httpStatus: number | null;
    lastFmErrorCode: number | null;
    category: DiscoveryFailureCategory;
    retryable: boolean;
  } {
    return {
      provider: this.provider,
      operation: this.operation,
      httpStatus: this.httpStatus,
      lastFmErrorCode: this.lastFmErrorCode,
      category: this.category,
      retryable: this.retryable,
    };
  }
}

/**
 * A failure that must end the whole operation: no partial result, no fallback to
 * another provider and no further lookups. Cached answers are unaffected.
 */
export function isDiscoveryHalt(
  error: unknown,
): error is DiscoveryProviderError & { category: DiscoveryHaltCategory } {
  return (
    error instanceof DiscoveryProviderError && isHaltCategory(error.category)
  );
}
