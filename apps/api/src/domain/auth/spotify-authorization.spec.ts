import {
  explainRefreshRejection,
  type RefreshRejectionEvidence,
} from './spotify-authorization';

const NOW = new Date('2027-01-01T00:00:00Z');

const daysAgo = (days: number) =>
  new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);

function evidence(
  overrides: Partial<RefreshRejectionEvidence> = {},
): RefreshRejectionEvidence {
  return {
    authorizedAt: daysAgo(10),
    issuedToCurrentClient: true,
    earlierRefreshOutcomeUnknown: false,
    now: NOW,
    ...overrides,
  };
}

describe('explainRefreshRejection', () => {
  it.each([1, 149])(
    'leaves a rejection %i days after authorizing unexplained, never as a certain revocation',
    (days) => {
      expect(
        explainRefreshRejection(evidence({ authorizedAt: daysAgo(days) })),
      ).toBe('unexplained');
    },
  );

  it.each([
    [
      'close to the assumed expiry',
      { authorizedAt: daysAgo(150) },
      'near_assumed_expiry',
    ],
    [
      'past the assumed expiry',
      { authorizedAt: daysAgo(200) },
      'near_assumed_expiry',
    ],
    ['of unknown age', { authorizedAt: null }, 'unknown_grant_age'],
    [
      'issued to another Spotify app',
      { issuedToCurrentClient: false },
      'other_client',
    ],
    [
      'possibly replaced by a refresh that never finished',
      { earlierRefreshOutcomeUnknown: true },
      'earlier_refresh_outcome_unknown',
    ],
  ])('labels a grant %s', (_label, overrides, cause) => {
    expect(explainRefreshRejection(evidence(overrides))).toBe(cause);
  });
});
