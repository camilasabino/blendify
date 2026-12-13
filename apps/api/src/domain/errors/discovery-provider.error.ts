export const DISCOVERY_FAILURE_CATEGORIES = [
  'authentication',
  'rate_limited',
  'timeout',
  'network',
  'provider_server',
  'invalid_response',
] as const;

export type DiscoveryFailureCategory =
  (typeof DISCOVERY_FAILURE_CATEGORIES)[number];

export class DiscoveryProviderError extends Error {
  readonly provider = 'lastfm' as const;
  readonly operation: string;
  readonly httpStatus: number | null;
  readonly lastFmErrorCode: number | null;
  readonly category: DiscoveryFailureCategory;
  readonly retryable: boolean;

  constructor(fields: {
    operation: string;
    httpStatus: number | null;
    lastFmErrorCode: number | null;
    category: DiscoveryFailureCategory;
    retryable: boolean;
  }) {
    super(`Last.fm ${fields.operation} failed (${fields.category})`);
    this.name = 'DiscoveryProviderError';
    this.operation = fields.operation;
    this.httpStatus = fields.httpStatus;
    this.lastFmErrorCode = fields.lastFmErrorCode;
    this.category = fields.category;
    this.retryable = fields.retryable;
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
