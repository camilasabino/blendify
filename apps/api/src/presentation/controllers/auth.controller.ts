import { Controller, Get, Post, Query, Res, Req, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import type { Response, Request } from 'express';
import { randomBytes } from 'node:crypto';
import { SpotifyAccessPolicy } from '@/domain/access/spotify-access.policy';
import { AuthService } from '@/infrastructure/auth/auth.service';
import {
  authErrorRedirectUrl,
  classifyAuthorizeError,
  classifyCallbackFailure,
  postLoginRedirectUrl,
  type AuthCallbackError,
} from '@/presentation/http/auth-callback-outcome';
import type { AuthSession, OkResponse } from '@blendify/contracts';
import { SpotifyIndependent } from '@/presentation/guards/spotify-access.guard';
import { stackFrames } from '@/presentation/filters/global-exception.filter';
import { RequestLimitError } from '@/presentation/http/request-limit.error';
import { requestIdentity } from '@/presentation/request-limits/rate-limit.guard';
import { RequestLimiter } from '@/presentation/request-limits/request-limiter';

@ApiTags('auth')
@SpotifyIndependent()
@Controller('api/auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
    private readonly spotifyAccess: SpotifyAccessPolicy,
    private readonly limiter: RequestLimiter,
  ) {}

  @Get('spotify')
  @ApiOperation({ summary: 'Start Spotify OAuth login' })
  login(@Res() res: Response): void {
    const state = randomBytes(16).toString('hex');
    this.auth.setOAuthStateCookie(res, state);
    res.redirect(this.auth.getLoginUrl(state));
  }

  @Get('spotify/callback')
  @ApiOperation({ summary: 'Spotify OAuth callback' })
  async callback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Query('error') error: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const frontend = this.config.getOrThrow<string>('FRONTEND_URL');

    /** No failed attempt may leave a session or a reusable OAuth state. */
    const fail = (outcome: AuthCallbackError): void => {
      this.auth.clearOAuthStateCookie(res);
      res.redirect(authErrorRedirectUrl(frontend, outcome));
    };

    if (error || !code) {
      const outcome = classifyAuthorizeError(error);
      this.logger.warn(`Spotify authorization unsuccessful: ${outcome}`);
      fail(outcome);
      return;
    }

    const storedState = req.cookies?.[AuthService.oauthStateCookieName] as
      string | undefined;
    if (!storedState || storedState !== state) {
      this.logger.warn('Spotify authorization unsuccessful: invalid_state');
      fail('invalid_state');
      return;
    }

    // Browsers sometimes hit the callback twice in parallel. Deduplicate by
    // state + authorization code so we only exchange/profile-fetch once.
    if (!this.auth.consumeOAuthState(state)) {
      this.logger.warn('Duplicate OAuth callback — reusing in-flight login');
    }

    try {
      // Consumed here, not by a guard, so a rejection still redirects the browser.
      await this.limiter.consume(
        'login',
        requestIdentity(req, this.limiter.clientIpSource),
      );
      const { token } = await this.auth.handleCallback(code);
      this.auth.setSessionCookie(res, token);
      this.auth.clearOAuthStateCookie(res);
      res.redirect(postLoginRedirectUrl(frontend));
    } catch (err) {
      const outcome = classifyCallbackFailure(err);
      this.logger.warn(`Spotify authorization unsuccessful: ${outcome}`);
      if (
        outcome === 'connection_failed' &&
        !(err instanceof RequestLimitError)
      ) {
        this.logger.error('OAuth callback failed', stackFrames(err));
      }
      fail(outcome);
    }
  }

  @Get('me')
  @ApiOperation({ summary: 'Current session user' })
  async me(@Req() req: Request): Promise<AuthSession> {
    const token = req.cookies?.[AuthService.cookieName] as string | undefined;
    const found = token ? await this.auth.getUserFromToken(token) : null;
    const spotifyAccess = this.spotifyAccess.allows(found);
    if (!found) {
      return { user: null, spotifyAccess };
    }

    return {
      user: {
        id: found.id,
        displayName: found.displayName,
        imageUrl: found.imageUrl ?? null,
      },
      spotifyAccess,
      ...(found.reconnectRequired && spotifyAccess
        ? { reconnectRequired: true as const }
        : {}),
    };
  }

  @Post('logout')
  @ApiOperation({ summary: 'Clear session cookie' })
  logout(@Res({ passthrough: true }) res: Response): OkResponse {
    this.auth.clearSessionCookie(res);
    return { ok: true };
  }
}
