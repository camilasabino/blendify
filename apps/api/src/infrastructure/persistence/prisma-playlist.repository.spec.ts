import {
  PlaylistDetailSchema,
  PlaylistGenerationSchema,
  PopularityMode,
  TrackOrderMode,
  emptySelectionFilters,
  type PlaylistGeneration,
  type PlaylistSeedDto,
} from '@blendify/contracts';
import type { Playlist as PlaylistModel } from '@prisma/client';
import { toPlaylistDetail } from '@/application/dto/playlist-response.dto';
import { Playlist } from '@/domain/playlist/playlist.entity';
import { PlaylistName } from '@/domain/value-objects/playlist-name.vo';
import { Track } from '@/domain/track/track.entity';
import { ArtistId } from '@/domain/value-objects/artist-id.vo';
import { TrackId } from '@/domain/value-objects/track-id.vo';
import { PrismaPlaylistRepository } from './prisma-playlist.repository';
import type { PrismaService } from './prisma.service';

const generation = {
  kind: 'artist_mix' as const,
  filters: emptySelectionFilters(),
  version: 2 as const,
  exclusions: { artists: [], tracks: [] },
  targetDurationMinutes: null,
  popularity: PopularityMode.BALANCED,
  orderMode: TrackOrderMode.ARTIST,
  tracksPerSeed: 10,
  seeds: [{ id: 'kid-id', name: 'The Kid LAROI' }],
};

function row(overrides: Partial<PlaylistModel> = {}): PlaylistModel {
  return {
    id: 'playlist-1',
    userId: 'user-1',
    name: 'Evening mix',
    description: '',
    spotifyId: 'spotify-1',
    spotifyUrl: 'https://open.spotify.com/playlist/spotify-1',
    kind: 'artist_mix',
    availability: 'available',
    availabilityCheckedAt: new Date('2026-01-01T00:00:00Z'),
    totalDurationMs: 141_000,
    seedCount: 1,
    trackCount: 1,
    seeds: [{ type: 'artist', id: 'kid-id', name: 'The Kid LAROI' }],
    generation,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

function createRepository() {
  const playlist = {
    findUnique: jest.fn().mockResolvedValue(null),
    findUniqueOrThrow: jest.fn(() => Promise.resolve(row())),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    deleteMany: jest.fn(),
  };
  const playlistCover = {
    create: jest.fn(),
    findUnique: jest.fn().mockResolvedValue(null),
    findMany: jest.fn().mockResolvedValue([]),
    findFirst: jest.fn(),
  };
  const prisma: {
    playlist: typeof playlist;
    playlistCover: typeof playlistCover;
    $transaction: jest.Mock;
  } = {
    playlist,
    playlistCover,
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation(
    (run: (tx: typeof prisma) => Promise<unknown>) => run(prisma),
  );
  return {
    prisma,
    repository: new PrismaPlaylistRepository(
      prisma as unknown as PrismaService,
    ),
  };
}

const artwork = 'https://i.scdn.co/image/artwork';

const providerTrack = Track.create({
  id: TrackId.create('track-1'),
  name: 'Stay',
  artistId: ArtistId.create('kid-id'),
  artistName: 'The Kid LAROI',
  durationMs: 141_000,
  popularity: 73,
  uri: 'spotify:track:track-1',
  albumName: 'F*ck Love',
  albumImageUrl: artwork,
  isrc: 'USUM72105936',
  externalUrl: 'https://open.spotify.com/track/track-1',
});

const settings = {
  version: 2 as const,
  exclusions: { artists: [], tracks: [] },
  targetDurationMinutes: null,
  popularity: PopularityMode.BALANCED,
  orderMode: TrackOrderMode.RANDOM,
  filters: emptySelectionFilters(),
};

const artistWithMetadata = {
  id: 'kid-id',
  name: 'The Kid LAROI',
  imageUrl: artwork,
  externalUrl: 'https://open.spotify.com/artist/kid-id',
};

const trackWithMetadata = {
  id: 'track-1',
  name: 'Stay',
  artistId: 'kid-id',
  artistName: 'The Kid LAROI',
  albumImageUrl: artwork,
  uri: 'spotify:track:track-1',
  durationMs: 141_000,
  popularity: 73,
};

const bareArtist = { id: 'kid-id', name: 'The Kid LAROI' };
const bareTrack = {
  id: 'track-1',
  name: 'Stay',
  artistId: 'kid-id',
  artistName: 'The Kid LAROI',
};

const recipes: Array<
  [string, PlaylistSeedDto, PlaylistGeneration, object, object]
> = [
  [
    'artist mix',
    { type: 'artist', ...artistWithMetadata },
    {
      ...settings,
      kind: 'artist_mix',
      tracksPerSeed: 10,
      seeds: [artistWithMetadata],
    },
    { type: 'artist', ...bareArtist },
    { ...settings, kind: 'artist_mix', tracksPerSeed: 10, seeds: [bareArtist] },
  ],
  [
    'genre mix',
    { type: 'genre', id: 'rock', name: 'Rock', imageUrl: artwork },
    {
      ...settings,
      kind: 'genre_mix',
      tracksPerSeed: 10,
      seeds: [{ id: 'rock', name: 'Rock' }],
    },
    { type: 'genre', id: 'rock', name: 'Rock' },
    {
      ...settings,
      kind: 'genre_mix',
      tracksPerSeed: 10,
      seeds: [{ id: 'rock', name: 'Rock' }],
    },
  ],
  [
    'artist discovery',
    { type: 'artist', ...artistWithMetadata },
    {
      ...settings,
      kind: 'discover_artist',
      targetTrackCount: 20,
      seed: artistWithMetadata,
    },
    { type: 'artist', ...bareArtist },
    {
      ...settings,
      kind: 'discover_artist',
      targetTrackCount: 20,
      seed: bareArtist,
    },
  ],
  [
    'track discovery',
    { type: 'track', ...trackWithMetadata },
    {
      ...settings,
      kind: 'discover_track',
      targetTrackCount: 20,
      seed: trackWithMetadata,
    },
    { type: 'track', ...bareTrack },
    {
      ...settings,
      kind: 'discover_track',
      targetTrackCount: 20,
      seed: bareTrack,
    },
  ],
];

describe('PrismaPlaylistRepository Spotify content minimization', () => {
  it.each(recipes)(
    'persists only identifiers, names and settings for a %s',
    async (_kind, seed, recipe, storedSeed, storedRecipe) => {
      const { prisma, repository } = createRepository();

      await repository.save(
        Playlist.create({
          id: 'playlist-1',
          userId: 'user-1',
          name: 'Evening mix',
          seeds: [seed],
          tracks: [providerTrack],
          generation: recipe,
        }),
      );
      const stored = prisma.playlist.create.mock.calls[0][0].data;

      expect(stored.seeds).toEqual([storedSeed]);
      expect(stored.generation).toEqual(storedRecipe);
      expect(PlaylistGenerationSchema.parse(stored.generation)).toEqual(
        storedRecipe,
      );
      expect(stored).not.toHaveProperty('tracks');
      expect(stored).not.toHaveProperty('imageUrl');
      expect(JSON.stringify(stored)).not.toContain(artwork);
      expect(JSON.stringify(stored)).not.toContain('spotify:track:');
      expect(stored).toMatchObject({
        trackCount: 1,
        totalDurationMs: 141_000,
      });
    },
  );

  it('loads a stored playlist with its counts and no tracks', async () => {
    const { prisma, repository } = createRepository();
    prisma.playlist.findUnique.mockResolvedValue(row({ trackCount: 25 }));

    const playlist = await repository.findById('playlist-1');

    expect(playlist?.tracks).toEqual([]);
    expect(playlist?.trackCount).toBe(25);
    expect(playlist?.totalDurationMs).toBe(141_000);
    expect(playlist?.spotifyId).toBe('spotify-1');
  });
});

describe('PrismaPlaylistRepository.deleteMany', () => {
  it('deletes only the given ids scoped to the given user in one statement', async () => {
    const prisma = {
      playlist: {
        deleteMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
    };
    const repository = new PrismaPlaylistRepository(
      prisma as unknown as PrismaService,
    );

    await repository.deleteMany('user-1', ['playlist-1', 'playlist-2']);

    expect(prisma.playlist.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', id: { in: ['playlist-1', 'playlist-2'] } },
    });
  });

  it('does not call the database when there are no ids to delete', async () => {
    const prisma = {
      playlist: {
        deleteMany: jest.fn(),
      },
    };
    const repository = new PrismaPlaylistRepository(
      prisma as unknown as PrismaService,
    );

    await repository.deleteMany('user-1', []);

    expect(prisma.playlist.deleteMany).not.toHaveBeenCalled();
  });
});

describe('PrismaPlaylistRepository Genre Mix region', () => {
  const genreMixRow = (): PlaylistModel => ({
    ...row(),
    kind: 'genre_mix',
    seeds: [{ type: 'genre', id: 'rock', name: 'Rock' }],
    generation: {
      kind: 'genre_mix',
      version: 2,
      exclusions: { artists: [], tracks: [] },
      targetDurationMinutes: null,
      popularity: PopularityMode.BALANCED,
      orderMode: TrackOrderMode.RANDOM,
      tracksPerSeed: 10,
      seeds: [{ id: 'rock', name: 'Rock' }],
      filters: {
        region: 'argentina',
        femaleVocals: false,
        releaseRange: null,
        excludeLive: false,
      },
    },
  });

  it('reads the region as filters.region', async () => {
    const { prisma, repository } = createRepository();
    prisma.playlist.findUnique.mockResolvedValue(genreMixRow());

    const playlist = await repository.findById('playlist-1');

    expect(playlist?.generation).toMatchObject({
      kind: 'genre_mix',
      filters: { region: 'argentina' },
    });
    expect(playlist?.generation).not.toHaveProperty('region');
  });

  it('keeps the region in the playlist detail summary', async () => {
    const { prisma, repository } = createRepository();
    prisma.playlist.findUnique.mockResolvedValue(genreMixRow());

    const playlist = await repository.findById('playlist-1');
    const detail = PlaylistDetailSchema.parse(toPlaylistDetail(playlist!));

    expect(detail.generation).toMatchObject({
      filters: { region: 'argentina' },
    });
    expect(detail.generation).not.toHaveProperty('region');
  });

  it('stores the recipe on insert and does not rewrite it afterwards', async () => {
    const { prisma, repository } = createRepository();
    prisma.playlist.findUnique.mockResolvedValueOnce(null);
    prisma.playlist.findUniqueOrThrow.mockResolvedValue(genreMixRow());

    const playlist = await repository.save(
      Playlist.create({
        id: 'playlist-1',
        userId: 'user-1',
        name: 'Evening mix',
        seeds: [{ type: 'genre', id: 'rock', name: 'Rock' }],
        tracks: [providerTrack],
        generation: PlaylistGenerationSchema.parse(genreMixRow().generation),
      }),
    );

    expect(
      prisma.playlist.create.mock.calls[0][0].data.generation,
    ).toMatchObject({
      filters: { region: 'argentina' },
    });
    expect(prisma.playlist.create.mock.calls[0][0].data.name).toBe(
      'Evening mix',
    );

    prisma.playlist.findUnique.mockResolvedValue({ id: 'playlist-1' });
    playlist.refreshPublicationUrl('https://open.spotify.com/playlist/next');
    await repository.save(playlist);

    expect(prisma.playlist.update.mock.calls[0][0].data).toEqual({
      spotifyUrl: 'https://open.spotify.com/playlist/next',
      availability: 'available',
      availabilityCheckedAt: playlist.availabilityCheckedAt,
    });
    expect(prisma.playlist.update.mock.calls[0][0].data).not.toHaveProperty(
      'name',
    );
    expect(prisma.playlist.update.mock.calls[0][0].data).not.toHaveProperty(
      'generation',
    );
    expect(prisma.playlistCover.create).not.toHaveBeenCalled();
  });

  it('stores a cover with the creation and does not replace it', async () => {
    const { prisma, repository } = createRepository();
    const cover = Buffer.from([1, 2, 3]);
    prisma.playlist.findUnique.mockResolvedValueOnce(null);
    prisma.playlistCover.findUnique.mockResolvedValue({
      playlistId: 'playlist-1',
    });

    const created = await repository.save(
      Playlist.create({
        id: 'playlist-1',
        userId: 'user-1',
        name: 'Evening mix',
        seeds: [{ type: 'artist', id: 'kid-id', name: 'Synthetic Artist' }],
        tracks: [providerTrack],
        generation: PlaylistGenerationSchema.parse(generation),
      }),
      cover,
    );

    expect(prisma.playlistCover.create).toHaveBeenCalledWith({
      data: {
        playlistId: 'playlist-1',
        image: Uint8Array.from(cover),
        byteSize: 3,
      },
    });
    expect(created.hasCover).toBe(true);

    prisma.playlistCover.findUnique.mockResolvedValue({
      playlistId: 'playlist-1',
    });
    prisma.playlist.findUnique.mockResolvedValue({ id: 'playlist-1' });
    const again = await repository.save(created, Buffer.from([9]));

    expect(prisma.playlistCover.create).toHaveBeenCalledTimes(1);
    expect(again.hasCover).toBe(true);
  });

  it('writes publication evidence only when it is newer than the stored check', async () => {
    const { prisma, repository } = createRepository();
    const checkedAt = new Date('2026-06-01T00:00:00.000Z');
    const playlist = Playlist.rehydrate({
      id: 'playlist-1',
      userId: 'user-1',
      name: PlaylistName.create('Evening mix'),
      description: 'original',
      spotifyId: 'spotify-1',
      spotifyUrl: 'https://open.spotify.com/playlist/spotify-1',
      seeds: [{ type: 'artist', id: 'kid-id', name: 'The Kid LAROI' }],
      generation,
      availability: 'absent',
      availabilityCheckedAt: checkedAt,
      hasCover: true,
      trackCount: 1,
      totalDurationMs: 141_000,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    prisma.playlist.updateMany.mockResolvedValue({ count: 1 });

    await expect(repository.applyPublicationEvidence(playlist)).resolves.toBe(
      true,
    );

    expect(prisma.playlist.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'playlist-1',
        userId: 'user-1',
        OR: [
          { availabilityCheckedAt: null },
          { availabilityCheckedAt: { lt: checkedAt } },
        ],
      },
      data: {
        spotifyUrl: 'https://open.spotify.com/playlist/spotify-1',
        availability: 'absent',
        availabilityCheckedAt: checkedAt,
      },
    });
    expect(prisma.playlist.updateMany.mock.calls[0][0].data).not.toHaveProperty(
      'name',
    );
    expect(prisma.playlist.updateMany.mock.calls[0][0].data).not.toHaveProperty(
      'generation',
    );
    expect(prisma.playlist.updateMany.mock.calls[0][0].data).not.toHaveProperty(
      'seeds',
    );
    expect(prisma.playlist.create).not.toHaveBeenCalled();
    expect(prisma.playlist.update).not.toHaveBeenCalled();
  });

  it('does not insert a playlist when newer evidence or a missing row rejects the write', async () => {
    const { prisma, repository } = createRepository();
    const playlist = Playlist.rehydrate({
      id: 'playlist-1',
      userId: 'user-1',
      name: PlaylistName.create('Evening mix'),
      description: '',
      seeds: [{ type: 'artist', id: 'kid-id', name: 'The Kid LAROI' }],
      generation,
      availability: 'available',
      availabilityCheckedAt: new Date('2026-06-01T00:00:00.000Z'),
      hasCover: false,
      trackCount: 1,
      totalDurationMs: 141_000,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    prisma.playlist.updateMany.mockResolvedValue({ count: 0 });

    await expect(repository.applyPublicationEvidence(playlist)).resolves.toBe(
      false,
    );
    expect(prisma.playlist.create).not.toHaveBeenCalled();
  });
});

describe('PrismaPlaylistRepository unreadable records', () => {
  const unreadable = (): PlaylistModel => ({
    ...row(),
    id: 'unreadable',
    generation: {
      kind: 'artist_mix',
      version: 2,
      exclusions: { artists: [], tracks: [] },
      targetDurationMinutes: null,
    },
  });

  it('treats an unreadable record as missing', async () => {
    const { prisma, repository } = createRepository();
    prisma.playlist.findUnique.mockResolvedValue(unreadable());

    await expect(repository.findById('unreadable')).resolves.toBeNull();
  });

  it('skips an unreadable record without hiding the readable ones', async () => {
    const { prisma, repository } = createRepository();
    prisma.playlist.findMany.mockResolvedValue([unreadable(), row()]);

    const playlists = await repository.listLibrary('user-1', {});

    expect(playlists.map((playlist) => playlist.id)).toEqual(['playlist-1']);
  });

  it('paginates over readable records only', async () => {
    const { prisma, repository } = createRepository();
    const readableRow = (id: string) => ({ ...row(), id });
    prisma.playlist.findMany
      .mockResolvedValueOnce([
        { id: 'a', seeds: row().seeds, generation },
        { id: 'unreadable', seeds: row().seeds, generation: { kind: 'x' } },
        { id: 'b', seeds: row().seeds, generation },
        { id: 'c', seeds: row().seeds, generation },
      ])
      .mockResolvedValueOnce([readableRow('c'), readableRow('b')]);

    const page = await repository.listLibraryPage('user-1', {
      limit: 2,
      offset: 1,
    });

    expect(page.total).toBe(3);
    expect(page.items.map((playlist) => playlist.id)).toEqual(['b', 'c']);
    expect(prisma.playlist.findMany).toHaveBeenNthCalledWith(2, {
      where: { id: { in: ['b', 'c'] } },
    });
  });

  it('returns an empty page past the last readable record', async () => {
    const { prisma, repository } = createRepository();
    prisma.playlist.findMany.mockResolvedValueOnce([
      { id: 'a', seeds: row().seeds, generation },
    ]);

    const page = await repository.listLibraryPage('user-1', {
      limit: 5,
      offset: 5,
    });

    expect(page).toEqual({ total: 1, items: [] });
    expect(prisma.playlist.findMany).toHaveBeenCalledTimes(1);
  });

  it('does not hide database errors', async () => {
    const { prisma, repository } = createRepository();
    prisma.playlist.findMany.mockRejectedValue(new Error('connection lost'));

    await expect(
      repository.listLibraryPage('user-1', { limit: 5, offset: 0 }),
    ).rejects.toThrow('connection lost');
  });
});
