import { Injectable } from '@nestjs/common';
import { User } from '@/domain/user/user.entity';
import {
  type AccountAuthorization,
  type PersistableUser,
  type UserRepositoryPort,
} from '@/domain/repositories/user.repository.port';
import { TokenCipher } from '@/infrastructure/security/token-cipher';
import { ERASED_DISPLAY_NAME } from './erased-profile';
import { PrismaService } from './prisma.service';

@Injectable()
export class PrismaUserRepository implements UserRepositoryPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: TokenCipher,
  ) {}

  async upsertWithTokens(data: PersistableUser): Promise<User> {
    const { spotifyId } = data;
    const account = {
      displayName: data.displayName,
      imageUrl: data.imageUrl ?? null,
      accessToken: this.cipher.encrypt(data.accessToken, {
        spotifyId,
        field: 'access',
      }),
      refreshToken: this.cipher.encrypt(data.refreshToken, {
        spotifyId,
        field: 'refresh',
      }),
      tokenExpiresAt: data.tokenExpiresAt,
      authorizedAt: data.authorizedAt,
      authorizedClientId: data.authorizedClientId,
      credentialsCheckedAt: data.authorizedAt,
      credentialsRejectedAt: null,
      refreshStartedAt: null,
    };
    const row = await this.prisma.user.upsert({
      where: { spotifyId },
      create: { id: data.id, spotifyId, ...account },
      update: account,
    });

    return this.toDomain(row);
  }

  async findById(id: string): Promise<User | null> {
    const row = await this.prisma.user.findUnique({ where: { id } });
    return row ? this.toDomain(row) : null;
  }

  async findBySpotifyId(spotifyId: string): Promise<User | null> {
    const row = await this.prisma.user.findUnique({ where: { spotifyId } });
    return row ? this.toDomain(row) : null;
  }

  async deleteById(id: string): Promise<boolean> {
    const { count } = await this.prisma.user.deleteMany({ where: { id } });
    return count > 0;
  }

  async findAuthorization(id: string): Promise<AccountAuthorization | null> {
    const row = await this.prisma.user.findUnique({
      where: { id },
      select: { authorizedAt: true, credentialsRejectedAt: true },
    });
    if (!row) {
      return null;
    }
    if (row.authorizedAt) {
      return { status: 'authorized', since: row.authorizedAt };
    }
    return row.credentialsRejectedAt
      ? { status: 'rejected', since: row.credentialsRejectedAt }
      : { status: 'none' };
  }

  // One conditional statement: a grant stored while it waits on the row lock
  // makes it match nothing.
  async deleteIfAuthorizationIs(
    id: string,
    expected: AccountAuthorization,
  ): Promise<boolean> {
    const { count } = await this.prisma.user.deleteMany({
      where: { id, ...whereAuthorizationIs(expected) },
    });
    return count > 0;
  }

  async recordTermsAcceptance(
    id: string,
    version: string,
    acceptedAt: Date,
  ): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({
      where: { id },
      data: { termsVersion: version, termsAcceptedAt: acceptedAt },
    });
    return count > 0;
  }

  private toDomain(row: {
    id: string;
    spotifyId: string;
    displayName: string;
    imageUrl: string | null;
    refreshToken: string | null;
    termsVersion: string | null;
    termsAcceptedAt: Date | null;
  }): User {
    return User.create({
      id: row.id,
      spotifyId: row.spotifyId,
      displayName:
        row.displayName === ERASED_DISPLAY_NAME ? '' : row.displayName,
      imageUrl: row.imageUrl ?? undefined,
      reconnectRequired: row.refreshToken === null,
      termsVersion: row.termsVersion ?? undefined,
      termsAcceptedAt: row.termsAcceptedAt ?? undefined,
    });
  }
}

function whereAuthorizationIs(authorization: AccountAuthorization) {
  if (authorization.status === 'authorized') {
    return { authorizedAt: authorization.since };
  }
  return {
    authorizedAt: null,
    credentialsRejectedAt:
      authorization.status === 'rejected' ? authorization.since : null,
  };
}
