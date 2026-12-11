const DAY_MS = 24 * 60 * 60 * 1000;

const ASSUMED_REFRESH_TOKEN_LIFETIME_MS = 180 * DAY_MS;
const EXPIRY_MARGIN_MS = 30 * DAY_MS;

export type RejectionCause =
  | 'unknown_grant_age'
  | 'other_client'
  | 'earlier_refresh_outcome_unknown'
  | 'near_assumed_expiry'
  | 'unexplained';

export interface RefreshRejectionEvidence {
  authorizedAt: Date | null;
  issuedToCurrentClient: boolean;
  earlierRefreshOutcomeUnknown: boolean;
  now: Date;
}

// Spotify answers `invalid_grant` alike for revoked, expired and replaced
// refresh tokens. This only labels what could explain a rejection, for
// diagnostics: nothing may be deleted on its basis.
export function explainRefreshRejection({
  authorizedAt,
  issuedToCurrentClient,
  earlierRefreshOutcomeUnknown,
  now,
}: RefreshRejectionEvidence): RejectionCause {
  if (!authorizedAt) {
    return 'unknown_grant_age';
  }
  if (!issuedToCurrentClient) {
    return 'other_client';
  }
  if (earlierRefreshOutcomeUnknown) {
    return 'earlier_refresh_outcome_unknown';
  }
  const age = now.getTime() - authorizedAt.getTime();
  return age < ASSUMED_REFRESH_TOKEN_LIFETIME_MS - EXPIRY_MARGIN_MS
    ? 'unexplained'
    : 'near_assumed_expiry';
}
