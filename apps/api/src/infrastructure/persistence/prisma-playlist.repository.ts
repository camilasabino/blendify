import { Injectable, Logger } from '@nestjs/common';
import { Prisma, type Playlist as PlaylistModel } from '@prisma/client';
import {
  PlaylistGenerationSchema,
  PlaylistSeedSchema,
  type PlaylistSeedDto,
} from '@melofuse/contracts';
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

  async save(playlist: Playlist, cover?: Buffer): Promise<Playlist> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.playlist.findUnique({
        where: { id: playlist.id },
        select: { id: true },
      });
      if (!existing) {
        await tx.playlist.create({ data: creationData(playlist) });
        if (cover) {
          await tx.playlistCover.create({
            data: {
              playlistId: playlist.id,
              image: Uint8Array.from(cover),
              byteSize: cover.length,
            },
          });
        }
      } else {
        await tx.playlist.update({
          where: { id: playlist.id },
          data: publicationData(playlist),
        });
      }

      const saved = await tx.playlist.findUniqueOrThrow({
        where: { id: playlist.id },
      });
      const storedCover = await tx.playlistCover.findUnique({
        where: { playlistId: playlist.id },
        select: { playlistId: true },
      });
      return this.toDomain(saved, storedCover !== null);
    });
  }

  async applyPublicationEvidence(playlist: Playlist): Promise<boolean> {
    const checkedAt = playlist.availabilityCheckedAt;
    if (!checkedAt) {
      return false;
    }

    const result = await this.prisma.playlist.updateMany({
      where: {
        id: playlist.id,
        userId: playlist.userId,
        OR: [
          { availabilityCheckedAt: null },
          { availabilityCheckedAt: { lt: checkedAt } },
        ],
      },
      data: publicationData(playlist),
    });
    return result.count === 1;
  }

  async findById(id: string): Promise<Playlist | null> {
    const row = await this.prisma.playlist.findUnique({ where: { id } });
    if (!row || !this.isReadable(row)) {
      return null;
    }
    const covers = await this.coverIds([row.id]);
    return this.toDomain(row, covers.has(row.id));
  }

  async findCover(userId: string, playlistId: string): Promise<Buffer | null> {
    const row = await this.prisma.playlistCover.findFirst({
      where: { playlistId, playlist: { userId } },
      select: { image: true },
    });
    return row ? Buffer.from(row.image) : null;
  }

  async countByOwner(userId: string): Promise<number> {
    return this.prisma.playlist.count({ where: { userId } });
  }

  async listLibrary(
    userId: string,
    filter: PlaylistLibraryFilter,
  ): Promise<Playlist[]> {
    const rows = await this.prisma.playlist.findMany({
      where: this.libraryWhere(userId, filter),
      orderBy: { createdAt: 'desc' },
    });
    const readable = rows.filter((row) => this.isReadable(row));
    const covers = await this.coverIds(readable.map((row) => row.id));
    return readable.map((row) => this.toDomain(row, covers.has(row.id)));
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
    const covers = await this.coverIds(pageIds);
    const items = pageIds.flatMap((id) => {
      const row = byId.get(id);
      return row ? [this.toDomain(row, covers.has(id))] : [];
    });
    return { total: readableIds.length, items };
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

  private async coverIds(playlistIds: string[]): Promise<Set<string>> {
    if (playlistIds.length === 0) {
      return new Set();
    }
    const rows = await this.prisma.playlistCover.findMany({
      where: { playlistId: { in: playlistIds } },
      select: { playlistId: true },
    });
    return new Set(rows.map((row) => row.playlistId));
  }

  private libraryWhere(
    userId: string,
    filter: PlaylistLibraryFilter,
  ): Prisma.PlaylistWhereInput {
    const q = filter.q?.trim();
    return {
      userId,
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

  private toDomain(row: PlaylistModel, hasCover: boolean): Playlist {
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
      availability: row.availability,
      availabilityCheckedAt: row.availabilityCheckedAt,
      hasCover,
      trackCount: row.trackCount,
      totalDurationMs: row.totalDurationMs,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }
}

function creationData(playlist: Playlist): Prisma.PlaylistUncheckedCreateInput {
  return {
    id: playlist.id,
    userId: playlist.userId,
    name: playlist.name.getValue(),
    description: playlist.description,
    spotifyId: playlist.spotifyId ?? null,
    spotifyUrl: playlist.spotifyUrl ?? null,
    kind: playlist.kind,
    availability: playlist.availability,
    availabilityCheckedAt: playlist.availabilityCheckedAt,
    totalDurationMs: playlist.totalDurationMs,
    seedCount: playlist.seeds.length,
    trackCount: playlist.trackCount,
    seeds: toJson(playlist.seeds.map(toDurableSeed)),
    generation: toJson(toDurableGeneration(playlist.generation)),
    createdAt: playlist.createdAt,
  };
}

function publicationData(playlist: Playlist): Prisma.PlaylistUpdateInput {
  return {
    spotifyUrl: playlist.spotifyUrl ?? null,
    availability: playlist.availability,
    availabilityCheckedAt: playlist.availabilityCheckedAt,
  };
}

function parseSeeds(value: Prisma.JsonValue): PlaylistSeedDto[] {
  return PlaylistSeedSchema.array().parse(value);
}

function toJson(value: unknown): Prisma.InputJsonValue {
  return structuredClone(value) as Prisma.InputJsonValue;
}
