export const GUEST_SPOTIFY_ACCESS_ENABLED = 'GUEST_SPOTIFY_ACCESS_ENABLED';
export const SPOTIFY_ALLOWED_USER_IDS = 'SPOTIFY_ALLOWED_USER_IDS';

export function parseGuestSpotifyAccessEnabled(
  raw: string | undefined,
): boolean {
  const value = raw?.trim().toLowerCase();
  if (!value || value === 'false') {
    return false;
  }
  if (value === 'true') {
    return true;
  }
  throw new Error(
    `Invalid ${GUEST_SPOTIFY_ACCESS_ENABLED} "${raw}". Use true or false.`,
  );
}

export function parseSpotifyAllowedUserIds(
  raw: string | undefined,
): ReadonlySet<string> {
  return new Set(
    (raw ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean),
  );
}
