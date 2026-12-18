export const LASTFM_ENABLED = 'LASTFM_ENABLED';

/** The Last.fm kill switch: on unless explicitly set to `false`. */
export function parseLastFmEnabled(raw: string | undefined): boolean {
  const value = raw?.trim();
  if (!value || value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  throw new Error(`${LASTFM_ENABLED} must be "true" or "false"`);
}
