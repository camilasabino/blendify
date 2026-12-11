import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { TermsAcceptanceRequiredError } from '@/domain/errors/terms-acceptance.errors';
import { TermsAgreement } from '@/domain/terms/terms-agreement';
import { AuthService } from '@/infrastructure/auth/auth.service';
import { TermsAcceptanceCookie } from '@/infrastructure/auth/terms-acceptance-cookie';

const TERMS_EXEMPT = 'termsExempt';

export const TermsExempt = () => SetMetadata(TERMS_EXEMPT, true);

@Injectable()
export class TermsAcceptanceGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly agreement: TermsAgreement,
    private readonly auth: AuthService,
    private readonly pending: TermsAcceptanceCookie,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.isExempt(context)) {
      return true;
    }

    const req = context.switchToHttp().getRequest<Request>();
    if (await this.hasAccepted(req)) {
      return true;
    }
    throw new TermsAcceptanceRequiredError(this.agreement.currentVersion);
  }

  private isExempt(context: ExecutionContext): boolean {
    return (
      this.reflector.getAllAndOverride<boolean | undefined>(TERMS_EXEMPT, [
        context.getHandler(),
        context.getClass(),
      ]) === true
    );
  }

  private async hasAccepted(req: Request): Promise<boolean> {
    const token = req.cookies?.[AuthService.cookieName] as string | undefined;
    const user = token ? await this.auth.getUserFromToken(token) : null;
    if (user) {
      return this.agreement.isAcceptedBy(user.termsVersion);
    }

    const pending = await this.pending.read(req);
    return this.agreement.isAcceptedBy(pending?.version);
  }
}
