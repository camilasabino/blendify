export const DISCOVERY_CATALOG = 'DISCOVERY_CATALOG' as const;

export type DiscoveryArtistIdentity = {
  name: string;
  mbid?: string;
};

export type SimilarArtistCandidate = {
  name: string;
  mbid?: string;
  match?: number;
  url?: string;
};

export type SimilarTrackCandidate = {
  name: string;
  artistName: string;
  mbid?: string;
  match?: number;
  playcount?: number;
  url?: string;
};

export type CatalogTrackCandidate = {
  artistName: string;
  trackName: string;
  playcount?: number;
  rank?: number;
};

export type ArtistTagCandidate = {
  name: string;
  count: number;
};

export interface DiscoveryCatalogPort {
  isConfigured(): boolean;
  /** Throws when the provider is switched off, before any cached answer. */
  assertAvailable(): void;
  getSimilarArtists(
    artistName: string,
    limit?: number,
  ): Promise<SimilarArtistCandidate[]>;
  getSimilarTracks(
    artistName: string,
    trackName: string,
    limit?: number,
  ): Promise<SimilarTrackCandidate[]>;
  getTopArtistsForTag(
    tag: string,
    limit?: number,
    page?: number,
  ): Promise<SimilarArtistCandidate[]>;
  getTopTracksForTag(
    tag: string,
    limit?: number,
    page?: number,
  ): Promise<CatalogTrackCandidate[]>;
  getTopTracksForArtist(
    artist: DiscoveryArtistIdentity,
    limit?: number,
  ): Promise<CatalogTrackCandidate[]>;
  getTopTagsForArtist(
    artist: DiscoveryArtistIdentity,
  ): Promise<ArtistTagCandidate[]>;
}
