import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'http';
import request from 'supertest';
import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import { GetPlaylistCoverUseCase } from '@/application/use-cases/get-playlist-cover.use-case';
import { BulkLibraryUseCase } from '@/application/use-cases/bulk-library.use-case';
import { RemovePlaylistFromLibraryUseCase } from '@/application/use-cases/remove-playlist-from-library.use-case';
import { RemovePublicationUseCase } from '@/application/use-cases/remove-publication.use-case';
import { GetPlaylistDetailUseCase } from '@/application/use-cases/get-playlist-detail.use-case';
import { ListLibraryPlaylistsUseCase } from '@/application/use-cases/list-library-playlists.use-case';
import { CheckPublicationAvailabilityUseCase } from '@/application/use-cases/check-publication-availability.use-case';
import { JwtAuthGuard } from '@/infrastructure/auth/jwt-auth.guard';
import { GlobalExceptionFilter } from '@/presentation/filters/global-exception.filter';
import { PlaylistsController } from './playlists.controller';
import { inMemoryRequestLimitProviders } from '@/presentation/request-limits/request-limits.testing';
import { listenOnLoopback } from '@/presentation/http/loopback.testing';

describe('PlaylistsController contracts', () => {
  let app: INestApplication;
  const library = { execute: jest.fn() };
  const availability = { execute: jest.fn() };
  const detail = { execute: jest.fn() };
  const remove = { execute: jest.fn() };
  const removePublication = { execute: jest.fn() };
  const bulk = { execute: jest.fn() };
  const cover = { execute: jest.fn() };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [PlaylistsController],
      providers: [
        { provide: ListLibraryPlaylistsUseCase, useValue: library },
        {
          provide: CheckPublicationAvailabilityUseCase,
          useValue: availability,
        },
        { provide: GetPlaylistDetailUseCase, useValue: detail },
        { provide: RemovePlaylistFromLibraryUseCase, useValue: remove },
        { provide: RemovePublicationUseCase, useValue: removePublication },
        { provide: BulkLibraryUseCase, useValue: bulk },
        { provide: GetPlaylistCoverUseCase, useValue: cover },
        ...inMemoryRequestLimitProviders(),
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: {
          switchToHttp(): { getRequest(): { user?: { id: string } } };
        }) {
          context.switchToHttp().getRequest().user = { id: 'user-1' };
          return true;
        },
      })
      .compile();

    app = module.createNestApplication();
    app.useGlobalFilters(new GlobalExceptionFilter());
    await listenOnLoopback(app);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  function httpServer(): Server {
    return app.getHttpServer() as Server;
  }

  it('serves a summary page and delegates pagination', async () => {
    const page = { playlists: [], total: 0, active: 0, deleted: 0 };
    library.execute.mockResolvedValue(page);

    await request(httpServer())
      .get('/api/playlists?limit=10&offset=20')
      .expect(200, page);

    expect(library.execute).toHaveBeenCalledWith('user-1', {
      limit: 10,
      offset: 20,
      q: undefined,
    });
  });

  it('delegates an availability check', async () => {
    const result = {
      completed: true,
      checkedCount: 1,
      availableCount: 1,
      absentCount: 0,
      notFoundCount: 0,
      unchangedCount: 0,
      error: null,
    };
    availability.execute.mockResolvedValue(result);

    await request(httpServer())
      .post('/api/playlists/availability')
      .expect(200, result);

    expect(availability.execute).toHaveBeenCalledWith('user-1');
  });

  it('removes a publication without deleting the local creation', async () => {
    const publication = {
      state: 'absent',
      spotifyUrl: 'https://open.spotify.com/playlist/playlist-1',
      checkedAt: '2026-12-13T00:00:00.000Z',
    };
    removePublication.execute.mockResolvedValue(publication);

    await request(httpServer())
      .post('/api/playlists/playlist-1/publication/remove')
      .expect(200, publication);

    expect(removePublication.execute).toHaveBeenCalledWith(
      'user-1',
      'playlist-1',
    );
    expect(remove.execute).not.toHaveBeenCalled();
  });

  it('serves the original cover as a private jpeg', async () => {
    cover.execute.mockResolvedValue(Buffer.from([0xff, 0xd8]));

    const response = await request(httpServer())
      .get('/api/playlists/playlist-1/cover')
      .expect(200);

    expect(response.headers['content-type']).toMatch(/image\/jpeg/);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(cover.execute).toHaveBeenCalledWith('user-1', 'playlist-1');
    expect(Buffer.from(response.body).subarray(0, 2)).toEqual(
      Buffer.from([0xff, 0xd8]),
    );
  });

  it('rejects a cover the account does not own', async () => {
    cover.execute.mockRejectedValue(
      BusinessRuleError.playlistNotFound('playlist-2'),
    );

    await request(httpServer())
      .get('/api/playlists/playlist-2/cover')
      .expect(404);

    expect(cover.execute).toHaveBeenCalledWith('user-1', 'playlist-2');
  });

  it('serves playlist detail separately from library summaries', async () => {
    const playlist = { id: 'playlist-1', tracks: [] };
    detail.execute.mockResolvedValue(playlist);

    await request(httpServer())
      .get('/api/playlists/playlist-1')
      .expect(200, playlist);

    expect(detail.execute).toHaveBeenCalledWith('user-1', 'playlist-1');
  });

  it('returns the normalized validation error envelope', async () => {
    const response = await request(httpServer())
      .post('/api/playlists/bulk')
      .send({ action: 'unknown' })
      .expect(400);

    expect(response.body).toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
  });
});
