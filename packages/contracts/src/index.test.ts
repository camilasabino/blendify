import { describe, expect, it } from "vitest";
import * as contracts from "./index";
import {
  MUSIC_REGIONS,
  MUSIC_REGION_NAMES,
  SELECTION_FILTER_SUPPORT,
  SelectionFiltersSchema,
  activeSelectionFilters,
  emptySelectionFilters,
  supportedSelectionFilters,
  supportsSelectionFilter,
  supportsAnySelectionFilter,
  PlaylistPublishIncompleteDetailsSchema,
  SpotifyFailureDetailsSchema,
  SpotifyThrottleDetailsSchema,
  ApiErrorResponseSchema,
  ArtistSchema,
  CreateTransferRequestSchema,
  GenerateDiscoverRequestSchema,
  GenerateMixRequestSchema,
  DiscoverArtistRequestSchema,
  DiscoverTrackRequestSchema,
  DiscoverTrackTargetSchema,
  GeneratedPlaylistSchema,
  GeneratedPlaylistStreamEventSchema,
  AvailabilityCheckResultSchema,
  MAX_ARTISTS,
  MAX_TRACKS,
  MIN_DISCOVER_TRACKS,
  PlaylistDetailSchema,
  PlaylistLibraryQuerySchema,
  PlaylistGenerationSchema,
  PlaylistSummarySchema,
  PlaylistTransferSchema,
  TRANSFER_TOKEN_MAX_LENGTH,
  TrackSchema,
  ArtistImagesSchema,
  RecipeArtworkRequestSchema,
  RecipeArtworkSchema,
  TrackSeedSchema,
} from "./index";

describe("playlist contracts", () => {
  it("applies canonical defaults to an artist mix", () => {
    const request = GenerateMixRequestSchema.parse({
      kind: "artist_mix",
      artistIds: ["artist-1"],
      tracksPerSeed: 10,
      popularity: "balanced",
    });

    expect(request).toMatchObject({
      name: "",
      description: "",
      orderMode: "random",
    });
  });

  it("rejects removed compatibility fields", () => {
    expect(() =>
      GenerateMixRequestSchema.parse({
        kind: "artist_mix",
        artistIds: ["artist-1"],
        tracksPerSeed: 10,
        popularity: "balanced",
        shuffle: true,
      }),
    ).toThrow();
  });

  it("enforces the shared artist selection limit", () => {
    const artistIds = Array.from(
      { length: MAX_ARTISTS + 1 },
      (_, index) => `artist-${index}`,
    );

    expect(() =>
      GenerateMixRequestSchema.parse({
        kind: "artist_mix",
        artistIds,
        tracksPerSeed: 1,
        popularity: "balanced",
      }),
    ).toThrow();
  });

  it("requires the matching seed shape for Discover", () => {
    expect(() =>
      GenerateDiscoverRequestSchema.parse({
        kind: "discover_track",
        trackId: "track-1",
        targetTrackCount: 30,
        popularity: "balanced",
      }),
    ).toThrow();
  });

  it("round-trips a versioned generation recipe", () => {
    const recipe = {
      version: 2,
      exclusions: { artists: [], tracks: [] },
      targetDurationMinutes: null,
      kind: "discover_artist",
      targetTrackCount: 30,
      seed: { id: "artist-1", name: "Artist" },
      filters: {
        region: null,
        femaleVocals: false,
        releaseRange: null,
        excludeLive: false,
      },
      popularity: "rarities",
      orderMode: "random",
    };

    expect(PlaylistGenerationSchema.parse(recipe)).toEqual(recipe);
  });

  it("uses one stable API error envelope", () => {
    expect(
      ApiErrorResponseSchema.parse({
        statusCode: 400,
        code: "VALIDATION_ERROR",
        message: "Invalid request",
        details: { field: "kind" },
      }),
    ).toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("parses library query parameters with numeric coercion", () => {
    expect(PlaylistLibraryQuerySchema.parse({ limit: "10" })).toMatchObject({
      limit: 10,
      offset: 0,
    });
  });

  it("keeps library summaries free of recipe and remote identity fields", () => {
    const summary = {
      id: "playlist-1",
      name: "Evening mix",
      kind: "artist_mix",
      seedCount: 1,
      trackCount: 1,
      totalDurationMs: 250_000,
      hasCover: false,
      createdAt: "2026-07-31T12:00:00.000Z",
      publication: {
        state: "available",
        spotifyUrl: "https://open.spotify.com/playlist/playlist-1",
        checkedAt: "2026-07-31T12:00:00.000Z",
      },
    };
    const generation = {
      version: 2,
      exclusions: { artists: [], tracks: [] },
      targetDurationMinutes: null,
      kind: "artist_mix" as const,
      tracksPerSeed: 1,
      seeds: [{ id: "artist-1", name: "Sade" }],
      filters: {
        region: null,
        femaleVocals: false,
        releaseRange: null,
        excludeLive: false,
      },
      popularity: "balanced" as const,
      orderMode: "random" as const,
    };

    expect(PlaylistSummarySchema.parse(summary)).toEqual(summary);
    expect(() =>
      PlaylistDetailSchema.parse({ ...summary, generation }),
    ).toThrow();
    expect(
      PlaylistDetailSchema.parse({
        ...summary,
        description: "A smooth selection",
        generation,
      }),
    ).not.toHaveProperty("tracks");
  });
});

describe("artist contracts", () => {
  it("carries the optional Spotify artist URL", () => {
    const artist = {
      id: "artist-1",
      name: "Sade",
      imageUrl: "https://i.scdn.co/image/sade",
      externalUrl: "https://open.spotify.com/artist/artist-1",
    };

    expect(ArtistSchema.parse(artist)).toEqual(artist);
    expect(
      ArtistSchema.parse({ id: "artist-1", name: "Sade", imageUrl: null }),
    ).not.toHaveProperty("externalUrl");
    expect(ArtistSchema.safeParse({ ...artist, externalUrl: "" }).success).toBe(
      false,
    );
  });
});

describe("track contracts", () => {
  const baseTrack = {
    id: "track-1",
    name: "Stay",
    artistId: "kid-id",
    artistName: "The Kid LAROI",
    durationMs: 141_000,
    popularity: 0,
    uri: "spotify:track:track-1",
  };

  it("accepts a track without optional metadata", () => {
    expect(TrackSchema.parse(baseTrack)).toEqual(baseTrack);
  });

  it("accepts credited artists, isrc and external url", () => {
    const track = {
      ...baseTrack,
      artists: [
        { id: "kid-id", name: "The Kid LAROI" },
        { name: "Uncredited Id" },
      ],
      isrc: "USUM72105936",
      externalUrl: "https://open.spotify.com/track/track-1",
    };

    expect(TrackSchema.parse(track)).toEqual(track);
  });

  it("rejects malformed credited artists", () => {
    expect(() =>
      TrackSchema.parse({ ...baseTrack, artists: [{ id: "x" }] }),
    ).toThrow();
    expect(() =>
      TrackSchema.parse({ ...baseTrack, artists: [{ name: "" }] }),
    ).toThrow();
    expect(() =>
      TrackSchema.parse({ ...baseTrack, artists: "The Kid LAROI" }),
    ).toThrow();
  });

  it("keeps 73, a real zero, and an unknown score distinct", () => {
    expect(TrackSchema.parse({ ...baseTrack, popularity: 73 }).popularity).toBe(
      73,
    );
    expect(TrackSchema.parse(baseTrack).popularity).toBe(0);
    expect(
      TrackSchema.parse({ ...baseTrack, popularity: null }).popularity,
    ).toBeNull();
    expect(
      TrackSchema.safeParse({ ...baseTrack, popularity: undefined }).success,
    ).toBe(false);
  });

  it("accepts an omitted, null, zero, or measured popularity on a track seed", () => {
    const seed = {
      id: baseTrack.id,
      name: baseTrack.name,
      artistId: baseTrack.artistId,
      artistName: baseTrack.artistName,
    };

    expect(TrackSeedSchema.parse(seed)).not.toHaveProperty("popularity");
    expect(
      TrackSeedSchema.parse({ ...seed, popularity: null }).popularity,
    ).toBe(null);
    expect(TrackSeedSchema.parse({ ...seed, popularity: 0 }).popularity).toBe(
      0,
    );
    expect(TrackSeedSchema.parse({ ...seed, popularity: 73 }).popularity).toBe(
      73,
    );
  });

  it("keeps portable metadata out of track seeds", () => {
    const seed = TrackSeedSchema.parse({
      ...baseTrack,
      artists: [{ id: "kid-id", name: "The Kid LAROI" }],
      isrc: "USUM72105936",
      externalUrl: "https://open.spotify.com/track/track-1",
    });

    expect(seed).not.toHaveProperty("artists");
    expect(seed).not.toHaveProperty("isrc");
    expect(seed).not.toHaveProperty("externalUrl");
  });
});

describe("selection filter contracts", () => {
  const genreMix = {
    kind: "genre_mix",
    genreIds: ["rock", "alternative rock"],
    tracksPerSeed: 10,
    popularity: "balanced",
  };
  const discoverArtist = {
    kind: "discover_artist",
    artistId: "radiohead",
    targetTrackCount: 10,
    popularity: "balanced",
  };
  const discoverTrack = {
    kind: "discover_track",
    trackId: "creep",
    track: {
      id: "creep",
      name: "Creep",
      artistId: "radiohead",
      artistName: "Radiohead",
    },
    targetTrackCount: 10,
    popularity: "balanced",
  };
  const recipe = {
    version: 2,
    exclusions: { artists: [], tracks: [] },
    targetDurationMinutes: null,
    kind: "genre_mix",
    tracksPerSeed: 10,
    seeds: [{ id: "rock", name: "Rock" }],
    popularity: "balanced",
    orderMode: "random",
  };

  it("keeps the curated canonical regions unchanged", () => {
    expect(MUSIC_REGIONS).toEqual([
      "latin",
      "american",
      "british",
      "argentina",
      "brazilian",
      "uruguay",
      "colombia",
      "mexico",
      "chile",
      "peru",
      "venezuela",
      "spanish",
    ]);
    expect(Object.keys(MUSIC_REGION_NAMES)).toEqual([...MUSIC_REGIONS]);
  });

  it("defaults every filter to inactive", () => {
    const empty = emptySelectionFilters();

    expect(empty).toEqual({
      region: null,
      femaleVocals: false,
      releaseRange: null,
      excludeLive: false,
    });
    expect(SelectionFiltersSchema.parse({})).toEqual(empty);
    expect(GenerateMixRequestSchema.parse(genreMix)).toMatchObject({
      filters: empty,
    });
    expect(GenerateDiscoverRequestSchema.parse(discoverArtist)).toMatchObject({
      filters: empty,
    });
  });

  it("supports artist-level filters only where Melofuse discovers the artists", () => {
    expect(SELECTION_FILTER_SUPPORT).toEqual({
      artist_mix: {
        region: false,
        femaleVocals: false,
        releaseRange: true,
        excludeLive: true,
      },
      genre_mix: {
        region: true,
        femaleVocals: true,
        releaseRange: true,
        excludeLive: true,
      },
      discover_artist: {
        region: true,
        femaleVocals: true,
        releaseRange: true,
        excludeLive: true,
      },
      discover_track: {
        region: true,
        femaleVocals: true,
        releaseRange: true,
        excludeLive: true,
      },
    });
    expect(supportsSelectionFilter("artist_mix", "region")).toBe(false);
    expect(supportsSelectionFilter("artist_mix", "femaleVocals")).toBe(false);
    expect(supportsSelectionFilter("artist_mix", "releaseRange")).toBe(true);
    expect(supportsSelectionFilter("discover_track", "region")).toBe(true);
    expect(supportsAnySelectionFilter("artist_mix")).toBe(true);
    expect(supportsAnySelectionFilter("genre_mix")).toBe(true);
  });

  it("lists active filters and drops unsupported ones for a kind", () => {
    const filters = {
      region: "argentina" as const,
      femaleVocals: true,
      releaseRange: { fromYear: 1990, toYear: 1999 },
      excludeLive: true,
    };

    expect(activeSelectionFilters(emptySelectionFilters())).toEqual([]);
    expect(activeSelectionFilters(filters)).toEqual([
      "region",
      "femaleVocals",
      "releaseRange",
      "excludeLive",
    ]);
    expect(supportedSelectionFilters("artist_mix", filters)).toEqual({
      region: null,
      femaleVocals: false,
      releaseRange: { fromYear: 1990, toYear: 1999 },
      excludeLive: true,
    });
    expect(supportedSelectionFilters("genre_mix", filters)).toEqual(filters);
  });

  it("carries every filter in genre mix and discover requests", () => {
    const filters = {
      region: "argentina",
      femaleVocals: true,
      releaseRange: { fromYear: 1990, toYear: 1999 },
      excludeLive: true,
    };

    expect(
      GenerateMixRequestSchema.parse({ ...genreMix, filters }),
    ).toMatchObject({ filters });
    expect(
      GenerateDiscoverRequestSchema.parse({ ...discoverArtist, filters }),
    ).toMatchObject({ filters });
    expect(
      GenerateDiscoverRequestSchema.parse({ ...discoverTrack, filters }),
    ).toMatchObject({ filters });
  });

  it.each([
    [{ fromYear: 1990, toYear: 1999 }],
    [{ fromYear: 2015 }],
    [{ toYear: 1999 }],
    [{ fromYear: 1995, toYear: 1995 }],
  ])("accepts the release range %p", (releaseRange) => {
    expect(
      GenerateMixRequestSchema.parse({
        ...genreMix,
        filters: { releaseRange },
      }).filters.releaseRange,
    ).toEqual(releaseRange);
  });

  it.each([
    ["an empty range", {}],
    ["a reversed range", { fromYear: 1999, toYear: 1990 }],
    ["a fractional year", { fromYear: 1990.5 }],
    ["a string year", { fromYear: "1990" }],
    ["a year before the supported bounds", { fromYear: 1800 }],
    ["a year after the supported bounds", { toYear: 3000 }],
    ["a decade field", { decade: 1990 }],
  ])("rejects %s", (_label, releaseRange) => {
    expect(
      GenerateMixRequestSchema.safeParse({
        ...genreMix,
        filters: { releaseRange },
      }).success,
    ).toBe(false);
  });

  it("rejects non-boolean vocal and live filters", () => {
    expect(
      GenerateMixRequestSchema.safeParse({
        ...genreMix,
        filters: { femaleVocals: "yes" },
      }).success,
    ).toBe(false);
    expect(
      GenerateMixRequestSchema.safeParse({
        ...genreMix,
        filters: { excludeLive: 1 },
      }).success,
    ).toBe(false);
  });

  it("carries one canonical region in genre mix and discover requests", () => {
    const filters = { region: "argentina" };

    expect(
      GenerateMixRequestSchema.parse({ ...genreMix, filters }),
    ).toMatchObject({ filters });
    expect(
      GenerateDiscoverRequestSchema.parse({ ...discoverArtist, filters }),
    ).toMatchObject({ filters });
    expect(
      GenerateDiscoverRequestSchema.parse({ ...discoverTrack, filters }),
    ).toMatchObject({ filters });
    expect(
      PlaylistGenerationSchema.parse({
        ...recipe,
        filters: { region: "brazilian" },
      }),
    ).toMatchObject({ filters: { region: "brazilian" } });
  });

  it.each(["Argentina", "argentinian rock", ["latin", "british"]])(
    "rejects %p as a region",
    (region) => {
      expect(
        GenerateMixRequestSchema.safeParse({ ...genreMix, filters: { region } })
          .success,
      ).toBe(false);
      expect(
        GenerateDiscoverRequestSchema.safeParse({
          ...discoverArtist,
          filters: { region },
        }).success,
      ).toBe(false);
    },
  );

  it("rejects unknown filters and the former top-level region field", () => {
    expect(
      GenerateMixRequestSchema.safeParse({
        ...genreMix,
        filters: { region: "latin", mood: "calm" },
      }).success,
    ).toBe(false);
    expect(
      GenerateMixRequestSchema.safeParse({ ...genreMix, region: "latin" })
        .success,
    ).toBe(false);
  });

  it("rejects artist-level filters on artist mixes", () => {
    const artistMix = {
      kind: "artist_mix",
      artistIds: ["artist-1"],
      tracksPerSeed: 10,
      popularity: "balanced",
    };

    expect(
      GenerateMixRequestSchema.safeParse({
        ...artistMix,
        filters: { region: "latin" },
      }).success,
    ).toBe(false);
    expect(
      GenerateMixRequestSchema.safeParse({
        ...artistMix,
        filters: { femaleVocals: true },
      }).success,
    ).toBe(false);
    expect(
      GenerateMixRequestSchema.safeParse({ ...artistMix, region: "latin" })
        .success,
    ).toBe(false);
  });

  it("accepts track-level filters on artist mixes", () => {
    const filters = {
      region: null,
      femaleVocals: false,
      releaseRange: { fromYear: 1980, toYear: 1989 },
      excludeLive: true,
    };

    expect(
      GenerateMixRequestSchema.parse({
        kind: "artist_mix",
        artistIds: ["artist-1"],
        tracksPerSeed: 10,
        popularity: "balanced",
        filters,
      }),
    ).toMatchObject({ filters });
  });

  it("requires the filters of a persisted recipe and rejects unsupported ones", () => {
    const recipe = {
      version: 2,
      exclusions: { artists: [], tracks: [] },
      targetDurationMinutes: null,
      kind: "artist_mix",
      tracksPerSeed: 10,
      seeds: [{ id: "artist-1", name: "Radiohead" }],
      popularity: "balanced",
      orderMode: "random",
    };

    expect(PlaylistGenerationSchema.safeParse(recipe).success).toBe(false);
    expect(
      PlaylistGenerationSchema.safeParse({
        ...recipe,
        filters: emptySelectionFilters(),
      }).success,
    ).toBe(true);
    expect(
      PlaylistGenerationSchema.safeParse({
        ...recipe,
        filters: { ...emptySelectionFilters(), femaleVocals: true },
      }).success,
    ).toBe(false);
  });

  it("limits persisted seeds to the product limits", () => {
    const recipe = {
      version: 2,
      exclusions: { artists: [], tracks: [] },
      targetDurationMinutes: null,
      kind: "artist_mix",
      tracksPerSeed: 1,
      popularity: "balanced",
      orderMode: "random",
      filters: emptySelectionFilters(),
    };
    const artists = (count: number) =>
      Array.from({ length: count }, (_, i) => ({ id: `a${i}`, name: `A${i}` }));

    expect(
      PlaylistGenerationSchema.safeParse({
        ...recipe,
        seeds: artists(MAX_ARTISTS),
      }).success,
    ).toBe(true);
    expect(
      PlaylistGenerationSchema.safeParse({
        ...recipe,
        seeds: artists(MAX_ARTISTS + 1),
      }).success,
    ).toBe(false);
  });
});

describe("guest generation contracts", () => {
  const artistMix = {
    kind: "artist_mix",
    artistIds: ["artist-1"],
    tracksPerSeed: 10,
    popularity: "balanced",
  };
  const genreMix = {
    kind: "genre_mix",
    genreIds: ["jazz"],
    tracksPerSeed: 10,
    popularity: "balanced",
  };
  const discoverArtist = {
    kind: "discover_artist",
    artistId: "artist-1",
    targetTrackCount: 15,
    popularity: "balanced",
  };
  const discoverTrack = {
    kind: "discover_track",
    trackId: "track-1",
    track: {
      id: "track-1",
      name: "Stay",
      artistId: "kid-id",
      artistName: "The Kid LAROI",
    },
    targetTrackCount: 15,
    popularity: "balanced",
  };
  const cases = [
    { schema: GenerateMixRequestSchema, body: artistMix },
    { schema: GenerateMixRequestSchema, body: genreMix },
    { schema: GenerateDiscoverRequestSchema, body: discoverArtist },
    { schema: GenerateDiscoverRequestSchema, body: discoverTrack },
  ];

  it.each(cases)(
    "accepts the $body.kind generation inputs",
    ({ schema, body }) => {
      const parsed = schema.parse(body);

      expect(parsed).toMatchObject({
        ...body,
        name: "",
        description: "",
        orderMode: "random",
      });
      expect(parsed).not.toHaveProperty("persistToLibrary");
      expect(parsed).not.toHaveProperty("coverImageBase64");
    },
  );

  it("accepts reused exclusions and a target duration without requiring them", () => {
    const parsed = GenerateMixRequestSchema.parse({
      ...genreMix,
      exclusions: {
        artists: ["Radiohead"],
        tracks: [{ title: "Creep", artist: "Radiohead" }],
      },
      targetDurationMinutes: 60,
    });

    expect(parsed.exclusions).toEqual({
      artists: ["Radiohead"],
      tracks: [{ title: "Creep", artist: "Radiohead" }],
    });
    expect(parsed.targetDurationMinutes).toBe(60);
    expect(GenerateDiscoverRequestSchema.parse(discoverArtist)).not.toHaveProperty(
      "exclusions",
    );
  });

  it.each(
    cases.flatMap(({ schema, body }) =>
      [
        { coverImageBase64: "aGVsbG8=" },
        { persistToLibrary: false },
        { market: "US" },
        { maxTracks: 10 },
        { displaySeeds: [] },
        { generation: {} },
      ].map((extra) => ({
        schema,
        body,
        field: Object.keys(extra)[0],
        extra,
      })),
    ),
  )("rejects $field on $body.kind", ({ schema, body, extra }) => {
    expect(schema.safeParse({ ...body, ...extra }).success).toBe(false);
  });

  it("limits generation progress to the generation phases", () => {
    expect(contracts.GENERATION_PHASES).toEqual([
      "resolving_seeds",
      "matching_tracks",
    ]);
    expect(
      contracts.GenerationPhaseSchema.safeParse("publishing").success,
    ).toBe(false);
  });

  const generated = {
    name: "Melofuse · Mix · Sade",
    description: "Made with Melofuse from Sade.",
    generation: {
      version: 2,
      exclusions: { artists: [], tracks: [] },
      targetDurationMinutes: null,
      kind: "artist_mix",
      tracksPerSeed: 1,
      seeds: [{ id: "artist-1", name: "Sade" }],
      filters: {
        region: null,
        femaleVocals: false,
        releaseRange: null,
        excludeLive: false,
      },
      popularity: "balanced",
      orderMode: "random",
    },
    seeds: [{ type: "artist", id: "artist-1", name: "Sade" }],
    tracks: [
      {
        id: "track-1",
        name: "Smooth Operator",
        artistId: "artist-1",
        artistName: "Sade",
        durationMs: 250_000,
        popularity: 0,
        uri: "spotify:track:track-1",
        artists: [{ id: "artist-1", name: "Sade" }],
        isrc: "GBBBM8400012",
        externalUrl: "https://open.spotify.com/track/track-1",
        releaseDate: "1984-07-16",
        releaseDatePrecision: "day",
      },
    ],
    coverArtwork: {
      imageUrl: "https://i.scdn.co/image/cover",
      spotifyUrl: "https://open.spotify.com/track/track-1",
    },
    transfer: {
      token: "signed-transfer-token",
      expiresAt: "2026-09-25T13:00:00.000Z",
    },
  };

  it("round-trips a generated playlist without destination state", () => {
    const parsed = GeneratedPlaylistSchema.parse({
      ...generated,
      id: "playlist-1",
      spotifyId: "spotify-1",
      status: "COMPLETED",
    });

    expect(parsed).toEqual(generated);
  });

  it("streams generated playlists with the shared event envelope", () => {
    const result = { type: "result", playlist: generated };

    expect(GeneratedPlaylistStreamEventSchema.parse(result)).toEqual(result);
    expect(
      GeneratedPlaylistStreamEventSchema.parse({
        type: "progress",
        phase: "matching_tracks",
        current: 1,
        total: 2,
        percent: 50,
      }),
    ).toMatchObject({ type: "progress" });
  });

  it("never exposes cover artwork without its Spotify link", () => {
    const { coverArtwork, ...withoutArtwork } = generated;

    expect(GeneratedPlaylistSchema.parse(withoutArtwork)).toEqual(
      withoutArtwork,
    );
    expect(
      GeneratedPlaylistSchema.safeParse({
        ...generated,
        coverArtwork: { imageUrl: coverArtwork.imageUrl },
      }).success,
    ).toBe(false);
    expect(
      GeneratedPlaylistSchema.parse({
        ...withoutArtwork,
        coverCandidateUrl: "https://images.example/cover.jpg",
      }),
    ).not.toHaveProperty("coverCandidateUrl");
  });

  it("accepts a generated playlist whose transfer is unavailable", () => {
    const unavailable = { ...generated, transfer: null };

    expect(GeneratedPlaylistSchema.parse(unavailable)).toEqual(unavailable);
    const { transfer: _transfer, ...withoutTransfer } = generated;
    expect(GeneratedPlaylistSchema.safeParse(withoutTransfer).success).toBe(
      false,
    );
  });
});

describe("transfer contracts", () => {
  it("accepts a transfer token and optional kept positions of its result", () => {
    expect(
      CreateTransferRequestSchema.parse({ transferToken: "token" }),
    ).toEqual({ transferToken: "token" });
    expect(
      CreateTransferRequestSchema.parse({
        transferToken: "token",
        trackPositions: [1, 3],
      }),
    ).toEqual({ transferToken: "token", trackPositions: [1, 3] });
    for (const trackPositions of [[], [0], [1.5], [MAX_TRACKS + 1]]) {
      expect(
        CreateTransferRequestSchema.safeParse({
          transferToken: "token",
          trackPositions,
        }).success,
      ).toBe(false);
    }
    expect(
      CreateTransferRequestSchema.safeParse({
        transferToken: "token",
        trackSelection: [{ position: 1, trackId: "t1" }],
      }).success,
    ).toBe(false);

    for (const extra of [
      { tracks: [] },
      { destination: "spotify" },
      { sourceName: "Other" },
      { sourceLogo: "https://evil.example/logo.png" },
      { userId: "user-1" },
      { accessToken: "spotify-token" },
    ]) {
      expect(
        CreateTransferRequestSchema.safeParse({
          transferToken: "token",
          ...extra,
        }).success,
      ).toBe(false);
    }
  });

  it("bounds the transfer token length", () => {
    expect(
      CreateTransferRequestSchema.safeParse({ transferToken: "" }).success,
    ).toBe(false);
    expect(
      CreateTransferRequestSchema.safeParse({
        transferToken: "x".repeat(TRANSFER_TOKEN_MAX_LENGTH + 1),
      }).success,
    ).toBe(false);
  });

  it("describes a provider-neutral transfer result", () => {
    const transfer = {
      url: "https://soundiiz.com/go/import-playlist/abc123",
      expiresAt: "2026-09-26T12:00:00.000Z",
      trackCount: 2,
    };

    expect(PlaylistTransferSchema.parse(transfer)).toEqual(transfer);
    expect(
      PlaylistTransferSchema.safeParse({ ...transfer, trackCount: 0 }).success,
    ).toBe(false);
    expect(
      PlaylistTransferSchema.safeParse({ ...transfer, url: "not a url" })
        .success,
    ).toBe(false);
  });

  it("requires the availability counters and rejects removedCount", () => {
    const result = {
      completed: true,
      checkedCount: 5,
      availableCount: 3,
      absentCount: 1,
      notFoundCount: 1,
      unchangedCount: 0,
      error: null,
    };
    expect(AvailabilityCheckResultSchema.parse(result)).toEqual(result);
    expect(AvailabilityCheckResultSchema.parse(result)).not.toHaveProperty(
      "removedCount",
    );
    expect(() =>
      AvailabilityCheckResultSchema.parse({ completed: true }),
    ).toThrow();
  });
});

describe("discover track targets", () => {
  const targets = Array.from(
    { length: MAX_TRACKS - MIN_DISCOVER_TRACKS + 1 },
    (_, index) => MIN_DISCOVER_TRACKS + index,
  );
  const discoverTrack = {
    id: "track-1",
    name: "Stay",
    artistId: "artist-1",
    artistName: "Sade",
  };

  it.each(targets)(
    "accepts discover target %s for both request kinds",
    (target) => {
      expect(DiscoverTrackTargetSchema.parse(target)).toBe(target);
      expect(
        DiscoverArtistRequestSchema.parse({
          kind: "discover_artist",
          artistId: "artist-1",
          targetTrackCount: target,
          popularity: "balanced",
        }).targetTrackCount,
      ).toBe(target);
      expect(
        DiscoverTrackRequestSchema.parse({
          kind: "discover_track",
          trackId: "track-1",
          track: discoverTrack,
          targetTrackCount: target,
          popularity: "balanced",
        }).targetTrackCount,
      ).toBe(target);
    },
  );

  it.each([0, -1, 51, 1.5, "1", null])(
    "rejects discover target %j",
    (target) => {
      expect(DiscoverTrackTargetSchema.safeParse(target).success).toBe(false);
      expect(
        DiscoverArtistRequestSchema.safeParse({
          kind: "discover_artist",
          artistId: "artist-1",
          targetTrackCount: target,
          popularity: "balanced",
        }).success,
      ).toBe(false);
      expect(
        DiscoverTrackRequestSchema.safeParse({
          kind: "discover_track",
          trackId: "track-1",
          track: discoverTrack,
          targetTrackCount: target,
          popularity: "balanced",
        }).success,
      ).toBe(false);
    },
  );

  it("rejects a discover request that omits the target", () => {
    expect(
      DiscoverArtistRequestSchema.safeParse({
        kind: "discover_artist",
        artistId: "artist-1",
        popularity: "balanced",
      }).success,
    ).toBe(false);
    expect(
      DiscoverTrackRequestSchema.safeParse({
        kind: "discover_track",
        trackId: "track-1",
        track: discoverTrack,
        popularity: "balanced",
      }).success,
    ).toBe(false);
  });

  it("round-trips preset and intermediate discover recipes", () => {
    for (const targetTrackCount of [1, 15, 23, 30, 31, 50]) {
      const artistRecipe = {
        version: 2 as const,
        exclusions: { artists: [], tracks: [] },
        targetDurationMinutes: null,
        kind: "discover_artist" as const,
        targetTrackCount,
        seed: { id: "artist-1", name: "Sade" },
        filters: {
          region: null,
          femaleVocals: false,
          releaseRange: null,
          excludeLive: false,
        },
        popularity: "balanced" as const,
        orderMode: "random" as const,
      };
      const trackRecipe = {
        version: 2 as const,
        exclusions: { artists: [], tracks: [] },
        targetDurationMinutes: null,
        kind: "discover_track" as const,
        targetTrackCount,
        seed: discoverTrack,
        filters: {
          region: "argentina" as const,
          femaleVocals: true,
          releaseRange: { toYear: 1999 },
          excludeLive: true,
        },
        popularity: "balanced" as const,
        orderMode: "random" as const,
      };
      expect(PlaylistGenerationSchema.parse(artistRecipe)).toEqual(
        artistRecipe,
      );
      expect(PlaylistGenerationSchema.parse(trackRecipe)).toEqual(trackRecipe);
      expect(
        GeneratedPlaylistSchema.parse({
          name: "Melofuse · Discover · Sade",
          description: "In the orbit of Sade.",
          generation: artistRecipe,
          seeds: [{ type: "artist", id: "artist-1", name: "Sade" }],
          tracks: [],
          transfer: null,
        }).generation,
      ).toEqual(artistRecipe);
    }
  });
});

describe("Spotify provider failure contracts", () => {
  it("describes an incomplete publication with its created playlist", () => {
    expect(
      PlaylistPublishIncompleteDetailsSchema.parse({
        spotifyId: "created-1",
        spotifyUrl: "https://open.spotify.com/playlist/created-1",
        failedStep: "add_tracks",
        tracksAdded: "unknown",
      }),
    ).toMatchObject({ failedStep: "add_tracks", tracksAdded: "unknown" });
    expect(
      PlaylistPublishIncompleteDetailsSchema.safeParse({
        spotifyId: "",
        spotifyUrl: null,
        failedStep: "upload_cover",
        tracksAdded: "none",
      }).success,
    ).toBe(false);
  });

  it("keeps the provider wait source separate from the wait itself", () => {
    expect(
      SpotifyThrottleDetailsSchema.parse({
        retryAfterSeconds: 20,
        retryAfterSource: "melofuse",
        reason: "rate_limit",
      }).retryAfterSource,
    ).toBe("melofuse");
    expect(
      SpotifyThrottleDetailsSchema.safeParse({
        retryAfterSeconds: 0,
        retryAfterSource: "spotify",
        reason: "rate_limit",
      }).success,
    ).toBe(false);
  });

  it("accepts operation, category and status without provider payloads", () => {
    expect(
      SpotifyFailureDetailsSchema.parse({
        operation: "createPlaylist",
        category: "upstream_error",
        status: 502,
        body: { secret: "dropped" },
      }),
    ).toEqual({
      operation: "createPlaylist",
      category: "upstream_error",
      status: 502,
    });
  });

  it("keeps a transient Spotify failure wait attributed to Spotify only", () => {
    const base = {
      operation: "searchArtists",
      category: "upstream_error",
      status: 503,
    };

    expect(
      SpotifyFailureDetailsSchema.parse({
        ...base,
        retryAfterSeconds: 30,
        retryAfterSource: "spotify",
      }),
    ).toEqual({ ...base, retryAfterSeconds: 30, retryAfterSource: "spotify" });
    expect(
      SpotifyFailureDetailsSchema.safeParse({
        ...base,
        retryAfterSeconds: 30,
        retryAfterSource: "melofuse",
      }).success,
    ).toBe(false);
    expect(
      SpotifyFailureDetailsSchema.safeParse({ ...base, retryAfterSeconds: 0 })
        .success,
    ).toBe(false);
  });
});

describe("AuthSessionSchema", () => {
  const user = { id: "user-1", displayName: "Camila", imageUrl: null };
  const terms = { version: contracts.TERMS_VERSION, accepted: true };

  it("carries no email address", () => {
    const parsed = contracts.AuthSessionSchema.parse({
      user: { ...user, email: "listener@example.invalid" },
      spotifyAccess: true,
      terms,
    });

    expect(parsed.user).toEqual(user);
  });

  it("reports a reconnect request without any deletion deadline", () => {
    const parsed = contracts.AuthSessionSchema.parse({
      user,
      spotifyAccess: true,
      terms,
      reconnectRequired: true,
      reconnect: { deletionScheduledAt: "2026-12-20T12:00:00.000Z" },
    });

    expect(parsed.reconnectRequired).toBe(true);
    expect(parsed).not.toHaveProperty("reconnect");
  });

  it("leaves the reconnect request out for a healthy session", () => {
    expect(
      contracts.AuthSessionSchema.parse({ user, spotifyAccess: true, terms })
        .reconnectRequired,
    ).toBeUndefined();
  });
});

describe("terms acceptance contracts", () => {
  it("publishes the agreement version as an ISO date", () => {
    expect(contracts.TERMS_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("requires the terms status on every session", () => {
    expect(
      contracts.AuthSessionSchema.safeParse({ user: null, spotifyAccess: true })
        .success,
    ).toBe(false);
    expect(
      contracts.AuthSessionSchema.safeParse({
        user: null,
        spotifyAccess: true,
        terms: { version: contracts.TERMS_VERSION, accepted: false },
      }).success,
    ).toBe(true);
  });

  it("accepts a bounded version string and nothing else", () => {
    expect(
      contracts.AcceptTermsRequestSchema.parse({
        version: contracts.TERMS_VERSION,
        extra: "dropped",
      }),
    ).toEqual({ version: contracts.TERMS_VERSION });
    expect(contracts.AcceptTermsRequestSchema.safeParse({}).success).toBe(
      false,
    );
    expect(
      contracts.AcceptTermsRequestSchema.safeParse({ version: "" }).success,
    ).toBe(false);
    expect(
      contracts.AcceptTermsRequestSchema.safeParse({ version: "x".repeat(41) })
        .success,
    ).toBe(false);
  });
});

describe("explicit classification contract", () => {
  const base = {
    id: "track-1",
    name: "Stay",
    artistId: "artist-1",
    artistName: "The Kid LAROI",
    durationMs: 141_000,
    popularity: null,
    uri: "spotify:track:track-1",
  };

  it.each([true, false])(
    "keeps an explicit classification of %s",
    (explicit) => {
      expect(TrackSchema.parse({ ...base, explicit }).explicit).toBe(explicit);
    },
  );

  it("keeps an unreported classification unreported instead of defaulting it", () => {
    const parsed = TrackSchema.parse(base);

    expect(parsed.explicit).toBeUndefined();
    expect("explicit" in parsed).toBe(false);
  });

  it("rejects a non-boolean classification", () => {
    expect(TrackSchema.safeParse({ ...base, explicit: "yes" }).success).toBe(
      false,
    );
    expect(TrackSchema.safeParse({ ...base, explicit: null }).success).toBe(
      false,
    );
  });

  it("accepts artist image responses from an API that predates profile links", () => {
    expect(
      ArtistImagesSchema.parse({ images: { a: "https://i.scdn.co/image/a" } }),
    ).toEqual({
      images: { a: "https://i.scdn.co/image/a" },
    });
    expect(
      ArtistImagesSchema.parse({
        images: {},
        urls: { a: "https://open.spotify.com/artist/a" },
      }).urls,
    ).toEqual({ a: "https://open.spotify.com/artist/a" });
  });

  it("accepts artwork lookups by id and rejects names, genres, and extra seeds", () => {
    expect(
      RecipeArtworkRequestSchema.parse({
        artistIds: ["sade", "portishead"],
        trackIds: [],
      }),
    ).toEqual({ artistIds: ["sade", "portishead"], trackIds: [] });
    expect(
      RecipeArtworkSchema.parse({
        artists: { sade: "https://i.scdn.co/image/sade" },
        tracks: {},
      }),
    ).toEqual({
      artists: { sade: "https://i.scdn.co/image/sade" },
      tracks: {},
    });

    expect(
      RecipeArtworkRequestSchema.safeParse({
        artistIds: ["sade"],
        trackIds: ["track-1", "track-2"],
      }).success,
    ).toBe(false);
    expect(
      RecipeArtworkRequestSchema.safeParse({
        artistIds: ["../sade"],
        trackIds: [],
      }).success,
    ).toBe(false);
    expect(
      RecipeArtworkRequestSchema.safeParse({
        artistIds: ["sade"],
        trackIds: [],
        names: ["Sade"],
      }).success,
    ).toBe(false);
    expect(
      RecipeArtworkSchema.safeParse({
        artists: {},
        tracks: {},
        names: { sade: "Sade" },
      }).success,
    ).toBe(false);
  });
});
