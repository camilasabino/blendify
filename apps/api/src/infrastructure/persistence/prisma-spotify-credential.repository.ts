import { Injectable } from '@nestjs/common';
import { CredentialsUnreadableError } from '@/domain/errors/credentials-unreadable.error';
import type {
  SpotifyCredentialRepositoryPort,
  SpotifyTokens,
  StoredSpotifyCredentials,
} from '@/domain/repositories/spotify-credential.repository.port';
import { TokenCipher } from '@/infrastructure/security/token-cipher';
import { ERASED_PROFILE } from './erased-profile';
import { PrismaService } from './prisma.service';

@Injectable()
export class PrismaSpotifyCredentialRepository implements SpotifyCredentialRepositoryPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: TokenCipher,
  ) {}

  async find(userId: string): Promise<StoredSpotifyCredentials | null> {
    const row = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!row?.accessToken || !row.refreshToken) {
      return null;
    }
    return {
      ...this.decrypt(row.spotifyId, row.accessToken, row.refreshToken),
      revision: row.refreshToken,
      tokenExpiresAt: row.tokenExpiresAt,
      authorizedAt: row.authorizedAt,
      authorizedClientId: row.authorizedClientId,
      checkedAt: row.credentialsCheckedAt,
      refreshStartedAt: row.refreshStartedAt,
    };
  }

  async claimRefresh(
    userId: string,
    previousStartedAt: Date | null,
    startedAt: Date,
  ): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({
      where: { id: userId, refreshStartedAt: previousStartedAt },
      data: { refreshStartedAt: startedAt },
    });
    return count > 0;
  }

  async releaseRefresh(
    userId: string,
    startedAt: Date,
    restoreTo: Date | null,
  ): Promise<void> {
    await this.prisma.user.updateMany({
      where: { id: userId, refreshStartedAt: startedAt },
      data: { refreshStartedAt: restoreTo },
    });
  }

  async rotate(
    userId: string,
    revision: string,
    tokens: SpotifyTokens,
    checkedAt: Date,
  ): Promise<boolean> {
    const row = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { spotifyId: true },
    });
    if (!row) {
      return false;
    }
    // updateMany never creates a row: a deleted or reconnected account stays as it is.
    const { count } = await this.prisma.user.updateMany({
      where: { id: userId, refreshToken: revision },
      data: {
        ...this.encrypt(row.spotifyId, tokens),
        tokenExpiresAt: tokens.tokenExpiresAt,
        credentialsCheckedAt: checkedAt,
        refreshStartedAt: null,
      },
    });
    return count > 0;
  }

  async discard(
    userId: string,
    revision: string,
    rejectedAt: Date,
  ): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({
      where: { id: userId, refreshToken: revision },
      data: {
        accessToken: null,
        refreshToken: null,
        authorizedAt: null,
        authorizedClientId: null,
        refreshStartedAt: null,
        credentialsRejectedAt: rejectedAt,
        ...ERASED_PROFILE,
      },
    });
    return count > 0;
  }

  async listDueForValidation(
    checkedBefore: Date,
    limit: number,
  ): Promise<string[]> {
    const rows = await this.prisma.user.findMany({
      where: {
        refreshToken: { not: null },
        OR: [
          { credentialsCheckedAt: null },
          { credentialsCheckedAt: { lt: checkedBefore } },
        ],
      },
      orderBy: { credentialsCheckedAt: { sort: 'asc', nulls: 'first' } },
      take: limit,
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  async reencryptOutdated(
    limit: number,
  ): Promise<{ reencrypted: number; unreadable: number }> {
    const current = this.cipher.currentPrefix;
    const rows = await this.prisma.user.findMany({
      where: {
        refreshToken: { not: null },
        refreshStartedAt: null,
        OR: [
          { NOT: { accessToken: { startsWith: current } } },
          { NOT: { refreshToken: { startsWith: current } } },
        ],
      },
      take: limit,
      select: {
        id: true,
        spotifyId: true,
        accessToken: true,
        refreshToken: true,
      },
    });

    let reencrypted = 0;
    let unreadable = 0;
    for (const row of rows) {
      const { accessToken, refreshToken } = row;
      if (!accessToken || !refreshToken) {
        continue;
      }
      try {
        const tokens = this.decrypt(row.spotifyId, accessToken, refreshToken);
        const { count } = await this.prisma.user.updateMany({
          where: { id: row.id, refreshToken, refreshStartedAt: null },
          data: this.encrypt(row.spotifyId, tokens),
        });
        reencrypted += count;
      } catch (error) {
        if (!(error instanceof CredentialsUnreadableError)) {
          throw error;
        }
        unreadable += 1;
      }
    }
    return { reencrypted, unreadable };
  }

  private encrypt(
    spotifyId: string,
    tokens: { accessToken: string; refreshToken: string },
  ): { accessToken: string; refreshToken: string } {
    return {
      accessToken: this.cipher.encrypt(tokens.accessToken, {
        spotifyId,
        field: 'access',
      }),
      refreshToken: this.cipher.encrypt(tokens.refreshToken, {
        spotifyId,
        field: 'refresh',
      }),
    };
  }

  private decrypt(
    spotifyId: string,
    accessToken: string,
    refreshToken: string,
  ): { accessToken: string; refreshToken: string } {
    return {
      accessToken: this.cipher.decrypt(accessToken, {
        spotifyId,
        field: 'access',
      }),
      refreshToken: this.cipher.decrypt(refreshToken, {
        spotifyId,
        field: 'refresh',
      }),
    };
  }
}
