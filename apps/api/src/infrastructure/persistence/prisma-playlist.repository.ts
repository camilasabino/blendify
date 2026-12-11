import { Injectable, Logger } from '@nestjs/common';
import {
  Playlist as PlaylistModel,
  PlaylistStatus as PrismaStatus,
  Prisma,
} from '@prisma/client';
import {
  PlaylistGenerationSchema,
  PlaylistSeedSchema,
  type PlaylistSeedDto,
} from '@blendify/contracts';
import { Playlist } from '@/domain/playlist/playlist.entity';
import { PlaylistName } from '@/domain/value-objects/playlist-name.vo';
import {
  PlaylistRepositoryPort,
  type PlaylistLibraryFilter,
} from '@/domain/repositories/playlist.repository.port';
import { toDurableGeneration, toDurableSeed } from './durable-recipe';
import { PrismaService } from './prisma.service';

@Injectable()
export class PrismaPlaylistRepository implements PlaylistRepositoryPort {
  private readonly logger = new Logger(PrismaPlaylistRepository.name);

  constructor(private readonly prisma: PrismaService) {}

  async save(playlist: Playlist): Promise<Playlist> {
    const tracksPerSeed =
      'tracksPerSeed' in playlist.generation
        ? playlist.generation.tracksPerSeed
        : null;
    const data = {
      userId: playlist.userId,
      name: playlist.name.getValue(),
      description: playlist.description,
      spotifyId: playlist.spotifyId ?? null,
      spotifyUrl: playlist.spotifyUrl ?? null,
      kind: playlist.kind,
      status: playlist.status,
      totalDurationMs: playlist.totalDurationMs,
      seedCount: playlist.seeds.length,
      trackCount: playlist.trackCount,
      tracksPerSeed,
      seeds: toJson(playlist.seeds.map(toDurableSeed)),
      generation: toJson(toDurableGeneration(playlist.generation)),
    };

    const saved = await this.prisma.playlist.upsert({
      where: { id: playlist.id },
      create: { id: playlist.id, ...data },
      update: data,
    });
    return this.toDomain(saved);
  }

  async findById(id: string): Promise<Playlist | null> {
    const row = await this.prisma.playlist.findUnique({ where: { id } });
    return row && this.isReadable(row) ? this.toDomain(row) : null;
  }

  async listLibrary(
    userId: string,
    filter: PlaylistLibraryFilter,
  ): Promise<Playlist[]> {
    const rows = await this.prisma.playlist.findMany({
      where: this.libraryWhere(userId, filter),
      orderBy: { createdAt: 'desc' },
    });
    return rows
      .filter((row) => this.isReadable(row))
      .map((row) => this.toDomain(row));
  }

  async listLibraryPage(
    userId: string,
    query: { limit: number; offset: number; q?: string },
  ): Promise<{ items: Playlist[]; total: number }> {
    const candidates = await this.prisma.playlist.findMany({
      where: this.libraryWhere(userId, { q: query.q }),
      orderBy: { createdAt: 'desc' },
      select: { id: true, seeds: true, generation: true },
    });
    const readableIds = candidates
      .filter((candidate) => this.isReadable(candidate))
      .map((candidate) => candidate.id);
    const pageIds = readableIds.slice(query.offset, query.offset + query.limit);
    if (pageIds.length === 0) {
      return { total: readableIds.length, items: [] };
    }

    const rows = await this.prisma.playlist.findMany({
      where: { id: { in: pageIds } },
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    const items = pageIds.flatMap((id) => {
      const row = byId.get(id);
      return row ? [this.toDomain(row)] : [];
    });
    return { total: readableIds.length, items };
  }

  async deleteFailedByUserId(userId: string): Promise<number> {
    const result = await this.prisma.playlist.deleteMany({
      where: { userId, status: PrismaStatus.FAILED },
    });
    return result.count;
  }

  async delete(id: string): Promise<void> {
    await this.prisma.playlist.delete({ where: { id } });
  }

  async deleteMany(userId: string, ids: string[]): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    await this.prisma.playlist.deleteMany({
      where: { userId, id: { in: ids } },
    });
  }

  private libraryWhere(
    userId: string,
    filter: PlaylistLibraryFilter,
  ): Prisma.PlaylistWhereInput {
    const q = filter.q?.trim();
    return {
      userId,
      status: { not: PrismaStatus.FAILED },
      ...(filter.playlistIds?.length ? { id: { in: filter.playlistIds } } : {}),
      ...(q ? { name: { contains: q, mode: 'insensitive' as const } } : {}),
    };
  }

  private isReadable(
    row: Pick<PlaylistModel, 'id' | 'seeds' | 'generation'>,
  ): boolean {
    const readable =
      PlaylistSeedSchema.array().safeParse(row.seeds).success &&
      PlaylistGenerationSchema.safeParse(row.generation).success;
    if (!readable) {
      this.logger.warn(`Skipping unreadable playlist record ${row.id}`);
    }
    return readable;
  }

  private toDomain(row: PlaylistModel): Playlist {
    const seeds = parseSeeds(row.seeds);
    const generation = PlaylistGenerationSchema.parse(row.generation);
    return Playlist.rehydrate({
      id: row.id,
      userId: row.userId,
      name: PlaylistName.create(row.name),
      description: row.description,
      spotifyId: row.spotifyId ?? undefined,
      spotifyUrl: row.spotifyUrl ?? undefined,
      seeds,
      generation,
      status: row.status,
      trackCount: row.trackCount,
      totalDurationMs: row.totalDurationMs,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }
}

function parseSeeds(value: Prisma.JsonValue): PlaylistSeedDto[] {
  return PlaylistSeedSchema.array().parse(value);
}

function toJson(value: unknown): Prisma.InputJsonValue {
  return structuredClone(value) as Prisma.InputJsonValue;
}
