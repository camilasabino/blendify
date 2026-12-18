export const LASTFM_URL = 'https://www.last.fm'
export const LASTFM_API_TERMS_URL = `${LASTFM_URL}/api/tos`

export function lastFmArtistUrl(name: string): string {
  const path = encodeURIComponent(name.trim()).replaceAll('%20', '+')
  return path ? `${LASTFM_URL}/music/${path}` : LASTFM_URL
}

export function lastFmArtistPageUrl(name: string, providerUrl?: string): string {
  return providerUrl?.startsWith(`${LASTFM_URL}/`)
    ? providerUrl
    : lastFmArtistUrl(name)
}
