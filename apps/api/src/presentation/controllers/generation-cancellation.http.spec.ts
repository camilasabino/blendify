import {
  Logger,
  type CanActivate,
  type ExecutionContext,
  type INestApplication,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { CreateSpotifyPreviewUseCase } from '@/application/use-cases/create-spotify-preview.use-case';
import { GeneratePlaylistUseCase } from '@/application/use-cases/generate-playlist.use-case';
import { GetSpotifyPreviewUseCase } from '@/application/use-cases/get-spotify-preview.use-case';
import { SaveSpotifyPreviewUseCase } from '@/application/use-cases/save-spotify-preview.use-case';
import {
  createWorld,
  titles,
} from '@/application/use-cases/generation-harness.testing';
import { memoryPreviewRepository } from '@/application/use-cases/spotify-preview-world.testing';
import { SPOTIFY_PREVIEW_REPOSITORY } from '@/domain/repositories/spotify-preview.repository.port';
import { JwtAuthGuard } from '@/infrastructure/auth/jwt-auth.guard';
import { GlobalExceptionFilter } from '@/presentation/filters/global-exception.filter';
import { OriginCsrfGuard } from '@/presentation/guards/origin-csrf.guard';
import { createBodyParser } from '@/presentation/http/body-limits';
import { listenOnLoopback } from '@/presentation/http/loopback.testing';
import { DEFAULT_GENERATION_CONCURRENCY } from '@/presentation/request-limits/request-limits.config';
import { inMemoryRequestLimitProviders } from '@/presentation/request-limits/request-limits.testing';
import { waitUntil } from '@/wait-until.testing';
import { PreviewsController } from './previews.controller';

const ORIGIN = 'http://127.0.0.1:5173';
const SADE = { id: '7kQp2NxR4vTe', name: 'Sade' };
const MIX_BODY = {
  kind: 'artist_mix',
  artistIds: [SADE.id],
  artists: [SADE],
  tracksPerSeed: 4,
  popularity: 'balanced',
};

class UserGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    context.switchToHttp().getRequest<{ user?: { id: string } }>().user = {
      id: 'user-1',
    };
    return true;
  }
}

describe('abandoned generation over HTTP', () => {
  let app: INestApplication;
  let generation: ReturnType<typeof createWorld>;
  let repository: ReturnType<typeof memoryPreviewRepository>;
  let closed: boolean[];
  let releaseResolve: () => void;
  let resolveStarted: boolean;

  beforeAll(() => {
    Logger.overrideLogger(false);
  });

  beforeEach(async () => {
    generation = createWorld({
      artists: [SADE],
      artistCharts: { Sade: titles('Sade', 8) },
    });
    repository = memoryPreviewRepository();
    closed = [];
    resolveStarted = false;
    const gate = new Promise<void>((resolve) => {
      releaseResolve = resolve;
    });
    const resolveTrack =
      generation.catalog.resolveTrack.getMockImplementation();
    generation.catalog.resolveTrack.mockImplementation(async (...args) => {
      resolveStarted = true;
      await gate;
      return resolveTrack!(...args);
    });

    const module = await Test.createTestingModule({
      controllers: [PreviewsController],
      providers: [
        CreateSpotifyPreviewUseCase,
        {
          provide: GeneratePlaylistUseCase,
          useValue: new GeneratePlaylistUseCase(
            generation.artistMix,
            generation.genreMix,
            generation.discover,
          ),
        },
        { provide: GetSpotifyPreviewUseCase, useValue: {} },
        { provide: SaveSpotifyPreviewUseCase, useValue: {} },
        { provide: SPOTIFY_PREVIEW_REPOSITORY, useValue: repository },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) => (key === 'FRONTEND_URL' ? ORIGIN : undefined),
          },
        },
        OriginCsrfGuard,
        { provide: APP_GUARD, useExisting: OriginCsrfGuard },
        ...inMemoryRequestLimitProviders({
          concurrency: { ...DEFAULT_GENERATION_CONCURRENCY, perClient: 1 },
        }),
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(new UserGuard())
      .compile();

    app = module.createNestApplication({ logger: false, bodyParser: false });
    app.use(createBodyParser());
    app.use(
      (
        _req: unknown,
        res: { once(event: 'close', listener: () => void): void },
        next: () => void,
      ) => {
        const index = closed.push(false) - 1;
        res.once('close', () => {
          closed[index] = true;
        });
        next();
      },
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    await listenOnLoopback(app);
  });

  afterEach(async () => {
    releaseResolve();
    await app.close();
  });

  function server(): Server {
    return app.getHttpServer() as Server;
  }

  function mix() {
    return request(server())
      .post('/api/previews/mix')
      .set('Origin', ORIGIN)
      .send(MIX_BODY);
  }

  function abandonableMix(accept: string) {
    const { port } = server().address() as AddressInfo;
    const call = httpRequest({
      host: '127.0.0.1',
      port,
      method: 'POST',
      path: '/api/previews/mix',
      headers: {
        'Content-Type': 'application/json',
        Origin: ORIGIN,
        Accept: accept,
      },
    });
    call.on('error', () => undefined);
    call.end(JSON.stringify(MIX_BODY));
    return call;
  }

  // An invalid body takes a slot and fails without reaching any provider.
  async function waitForFreeSlot(): Promise<void> {
    let status = 429;
    while (status === 429) {
      const res = await request(server())
        .post('/api/previews/mix')
        .set('Origin', ORIGIN)
        .send({});
      status = res.status;
    }
  }

  it.each(['application/x-ndjson', 'application/json'])(
    'stops calling Spotify, stores nothing and frees the slot (%s)',
    async (accept) => {
      const create = jest.spyOn(repository, 'create');
      const call = abandonableMix(accept);
      await waitUntil(() => resolveStarted, 'the first track lookup');
      await mix().expect(429);
      const spotifyRequests = generation.spotify.calls.length;

      call.destroy();
      await waitUntil(() => closed[0], 'the server to see the close');
      releaseResolve();
      await waitForFreeSlot();

      expect(generation.spotify.calls).toHaveLength(spotifyRequests);
      expect(create).not.toHaveBeenCalled();

      await mix().expect(201);
      expect(create).toHaveBeenCalledTimes(1);
      expect(generation.spotify.calls.length).toBeGreaterThan(spotifyRequests);
    },
  );
});
