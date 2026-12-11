import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { SpotifyAccessPolicy } from '@/domain/access/spotify-access.policy';
import { SpotifyAccessRestrictedError } from '@/domain/errors/spotify-access-restricted.error';
import type { User } from '@/domain/user/user.entity';
import { AuthService } from '@/infrastructure/auth/auth.service';

const SPOTIFY_INDEPENDENT = 'spotifyIndependent';

export const SpotifyIndependent = () => SetMetadata(SPOTIFY_INDEPENDENT, true);

@Injectable()
export class SpotifyAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly access: SpotifyAccessPolicy,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.access.isPublic || this.isSpotifyIndependent(context)) {
      return true;
    }

    const user = await this.sessionUser(
      context.switchToHttp().getRequest<Request>(),
    );
    if (!this.access.allows(user)) {
      throw new SpotifyAccessRestrictedError(user !== null);
    }
    return true;
  }

  private isSpotifyIndependent(context: ExecutionContext): boolean {
    return (
      this.reflector.getAllAndOverride<boolean | undefined>(
        SPOTIFY_INDEPENDENT,
        [context.getHandler(), context.getClass()],
      ) === true
    );
  }

  private async sessionUser(req: Request): Promise<User | null> {
    const token = req.cookies?.[AuthService.cookieName] as string | undefined;
    return token ? this.auth.getUserFromToken(token) : null;
  }
}
