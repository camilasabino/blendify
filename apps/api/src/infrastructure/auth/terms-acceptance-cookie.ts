import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { CookieOptions, Request, Response } from 'express';
import { createHmac } from 'node:crypto';

const COOKIE_NAME = 'blendify_terms';
const COOKIE_PURPOSE = 'blendify:terms-acceptance';
const ACCEPTANCE_TTL_SECONDS = 24 * 60 * 60;

export interface PendingTermsAcceptance {
  version: string;
  acceptedAt: Date;
}

interface TermsPayload {
  terms: string;
  iat: number;
}

@Injectable()
export class TermsAcceptanceCookie {
  private readonly secret: string;

  constructor(
    config: ConfigService,
    private readonly jwt: JwtService,
  ) {
    this.secret = createHmac('sha256', config.getOrThrow<string>('JWT_SECRET'))
      .update(COOKIE_PURPOSE)
      .digest('hex');
  }

  async issue(res: Response, version: string): Promise<void> {
    const token = await this.jwt.signAsync(
      { terms: version },
      {
        secret: this.secret,
        algorithm: 'HS256',
        expiresIn: ACCEPTANCE_TTL_SECONDS,
      },
    );
    res.cookie(COOKIE_NAME, token, this.options());
  }

  async read(req: Request): Promise<PendingTermsAcceptance | null> {
    const token = req.cookies?.[COOKIE_NAME] as string | undefined;
    if (!token) {
      return null;
    }

    try {
      const payload = await this.jwt.verifyAsync<TermsPayload>(token, {
        secret: this.secret,
        algorithms: ['HS256'],
      });
      return {
        version: payload.terms,
        acceptedAt: new Date(payload.iat * 1000),
      };
    } catch {
      return null;
    }
  }

  clear(res: Response): void {
    res.clearCookie(COOKIE_NAME, this.options());
  }

  private options(): CookieOptions {
    return { httpOnly: true, secure: true, sameSite: 'lax', path: '/' };
  }

  static get cookieName(): string {
    return COOKIE_NAME;
  }
}
