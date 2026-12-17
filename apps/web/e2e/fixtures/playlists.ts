import {
  emptySelectionFilters,
  type GeneratedPlaylistDto,
  type GenerationProgress,
  type PlaylistDetail,
  type SpotifyDestinationDto,
  type SpotifyPreviewDto,
  type SpotifyPreviewStateDto,
} from "@melofuse/contracts";

const jazzGeneration: GeneratedPlaylistDto["generation"] = {
  version: 2,
  exclusions: { artists: [], tracks: [] },
  targetDurationMinutes: null,
  kind: "genre_mix",
  tracksPerSeed: 1,
  seeds: [{ id: "jazz", name: "Jazz" }],
  popularity: "balanced",
  orderMode: "random",
  filters: emptySelectionFilters(),
};

const jazzTrack: GeneratedPlaylistDto["tracks"][number] = {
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

function jazzVariant(
  index: number,
  name: string,
  durationMs: number,
): GeneratedPlaylistDto["tracks"][number] {
  return {
    ...jazzTrack,
    id: `track-${index}`,
    name,
    durationMs,
    uri: `spotify:track:track-${index}`,
    externalUrl: `https://open.spotify.com/track/track-${index}`,
  };
}

export const jazzTracks: GeneratedPlaylistDto["tracks"] = [
  jazzTrack,
  jazzVariant(2, "Second Light", 586_000),
  jazzVariant(3, "Third Room", 337_000),
];

export const generationProgress: GenerationProgress = {
  phase: "matching_tracks",
  current: 1,
  total: 1,
  percent: 90,
};

export const guestJazzPlaylist: GeneratedPlaylistDto = {
  name: "Melofuse · Mix · Jazz",
  description: "Jazz, blended.",
  generation: jazzGeneration,
  seeds: [{ type: "genre", id: "jazz", name: "Jazz" }],
  tracks: [jazzTrack],
  transfer: null,
};

export const guestJazzPlaylistWithTransfer: GeneratedPlaylistDto = {
  ...guestJazzPlaylist,
  transfer: {
    token: "e2e-transfer-token",
    expiresAt: "2099-01-01T00:00:00.000Z",
  },
};

export const spotifyJazzPlaylist: PlaylistDetail = {
  id: "playlist-1",
  name: "Melofuse · Mix · Jazz",
  description: "",
  kind: "genre_mix",
  seedCount: 1,
  trackCount: 1,
  totalDurationMs: 545_000,
  hasCover: false,
  createdAt: "2026-09-25T12:00:00.000Z",
  publication: {
    state: "available",
    spotifyUrl: "https://open.spotify.com/playlist/playlist-1",
    checkedAt: "2026-09-25T12:00:00.000Z",
  },
  generation: jazzGeneration,
};

export const PREVIEW_ID = "AAAAAAAAAAAAAAAAAAAAAA";
export const SECOND_PREVIEW_ID = "BBBBBBBBBBBBBBBBBBBBBB";

export function jazzPreview(
  overrides: Partial<SpotifyPreviewDto> = {},
): SpotifyPreviewDto {
  return {
    previewId: PREVIEW_ID,
    expiresAt: "2099-01-01T00:30:00.000Z",
    playlist: {
      name: guestJazzPlaylist.name,
      description: guestJazzPlaylist.description,
      generation: guestJazzPlaylist.generation,
      seeds: guestJazzPlaylist.seeds,
      tracks: guestJazzPlaylist.tracks,
    },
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
  { status: 'published' }
> = {
  status: "published",
  spotifyUrl: "https://open.spotify.com/playlist/playlist-1",
  spotifyId: "playlist-1",
  savedToLibrary: true,
  coverUploadFailed: false,
};
