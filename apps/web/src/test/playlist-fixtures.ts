import type {
  AvailabilityCheckResult,
  GeneratedPlaylistDto,
  PlaylistDetail,
  PlaylistLibraryPage,
  PlaylistSummary,
  SpotifyDestinationDto,
  SpotifyPreviewDto,
  SpotifyPreviewStateDto,
  TrackDto,
} from "@blendify/contracts";

export const jazzGeneration: PlaylistDetail["generation"] = {
  version: 2,
  exclusions: { artists: [], tracks: [] },
  targetDurationMinutes: null,
  kind: "genre_mix",
  tracksPerSeed: 1,
  seeds: [{ id: "jazz", name: "Jazz" }],
  filters: {
    region: null,
    femaleVocals: false,
    releaseRange: null,
    excludeLive: false,
  },
  popularity: "balanced",
  orderMode: "random",
};

export const jazzTrack: TrackDto = {
  id: "track-1",
  name: "So What",
  artistId: "artist-1",
  artistName: "Miles Davis",
  artists: [
    { id: "artist-1", name: "Miles Davis" },
    { id: "artist-2", name: "John Coltrane" },
  ],
  albumName: "Kind of Blue",
  durationMs: 545_000,
  popularity: 0,
  uri: "spotify:track:track-1",
  externalUrl: "https://open.spotify.com/track/track-1",
};

function jazzVariant(index: number, name: string, durationMs: number): TrackDto {
  return {
    ...jazzTrack,
    id: `track-${index}`,
    name,
    durationMs,
    uri: `spotify:track:track-${index}`,
    externalUrl: `https://open.spotify.com/track/track-${index}`,
  };
}

export const jazzTracks: TrackDto[] = [
  jazzTrack,
  jazzVariant(2, "Second Light", 586_000),
  jazzVariant(3, "Third Room", 337_000),
];

export const guestJazzPlaylist: GeneratedPlaylistDto = {
  name: "Blendify · Mix · Jazz",
  description: "Jazz, blended.",
  generation: jazzGeneration,
  seeds: [{ type: "genre", id: "jazz", name: "Jazz" }],
  tracks: [jazzTrack],
  transfer: null,
};

const checkedAt = "2026-09-25T12:00:00.000Z";

export const activePlaylist: PlaylistSummary = {
  id: "playlist-1",
  name: "Evening mix",
  kind: "artist_mix",
  seedCount: 1,
  trackCount: 10,
  totalDurationMs: 2_400_000,
  hasCover: false,
  createdAt: checkedAt,
  publication: {
    state: "available",
    spotifyUrl: "https://open.spotify.com/playlist/playlist-1",
    checkedAt,
  },
};

export const emptyLibraryPage: PlaylistLibraryPage = {
  playlists: [],
  total: 0,
  limit: 10,
  offset: 0,
};

export const cleanAvailabilityResult: AvailabilityCheckResult = {
  completed: true,
  checkedCount: 1,
  availableCount: 1,
  absentCount: 0,
  notFoundCount: 0,
  unchangedCount: 0,
  error: null,
};

export const spotifyJazzPlaylist: PlaylistDetail = {
  id: "playlist-1",
  name: "Blendify · Mix · Jazz",
  description: "",
  kind: "genre_mix",
  seedCount: 1,
  trackCount: 1,
  totalDurationMs: 545_000,
  hasCover: false,
  createdAt: checkedAt,
  publication: {
    state: "available",
    spotifyUrl: "https://open.spotify.com/playlist/playlist-1",
    checkedAt,
  },
  generation: jazzGeneration,
};

export const PREVIEW_ID = "AAAAAAAAAAAAAAAAAAAAAA";
export const PREVIEW_LIFETIME_MS = 30 * 60_000;

export const jazzPreviewPlaylist: SpotifyPreviewDto["playlist"] = {
  name: guestJazzPlaylist.name,
  description: guestJazzPlaylist.description,
  generation: guestJazzPlaylist.generation,
  seeds: guestJazzPlaylist.seeds,
  tracks: guestJazzPlaylist.tracks,
};

export function jazzPreview(
  overrides: Partial<SpotifyPreviewDto> = {},
): SpotifyPreviewDto {
  return {
    previewId: PREVIEW_ID,
    expiresAt: new Date(Date.now() + PREVIEW_LIFETIME_MS).toISOString(),
    playlist: jazzPreviewPlaylist,
    ...overrides,
  };
}

export function previewState(
  destination: SpotifyDestinationDto | null,
  overrides: Partial<SpotifyPreviewStateDto> = {},
): SpotifyPreviewStateDto {
  const { previewId, expiresAt, playlist } = jazzPreview();
  return { previewId, expiresAt, playlist, destination, ...overrides };
}

export const publishedDestination: Extract<
  SpotifyDestinationDto,
  { status: "published" }
> = {
  status: "published",
  spotifyUrl: "https://open.spotify.com/playlist/playlist-1",
  spotifyId: "playlist-1",
  savedToLibrary: true,
  coverUploadFailed: false,
};
