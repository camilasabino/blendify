import { Body, Controller, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
  AcceptTermsRequestSchema,
  type AcceptTermsRequest,
  type TermsStatus,
} from '@blendify/contracts';
import { RecordTermsAcceptanceUseCase } from '@/application/use-cases/record-terms-acceptance.use-case';
import { TermsVersionMismatchError } from '@/domain/errors/terms-acceptance.errors';
import type { User } from '@/domain/user/user.entity';
import { TermsAgreement } from '@/domain/terms/terms-agreement';
import { OptionalJwtAuthGuard } from '@/infrastructure/auth/optional-jwt-auth.guard';
import { TermsAcceptanceCookie } from '@/infrastructure/auth/terms-acceptance-cookie';
import { SpotifyIndependent } from '@/presentation/guards/spotify-access.guard';
import { TermsExempt } from '@/presentation/guards/terms-acceptance.guard';
import { ZodValidationPipe } from '@/presentation/pipes/zod-validation.pipe';

@ApiTags('terms')
@SpotifyIndependent()
@TermsExempt()
@UseGuards(OptionalJwtAuthGuard)
@Controller('api/terms')
export class TermsController {
  constructor(
    private readonly agreement: TermsAgreement,
    private readonly record: RecordTermsAcceptanceUseCase,
    private readonly pending: TermsAcceptanceCookie,
  ) {}

  @Post('accept')
  @ApiOperation({
    summary:
      'Accept the current Terms of Use: stored on the signed-in account, or held in a short-lived cookie until sign-in.',
  })
  async accept(
    @Body(new ZodValidationPipe(AcceptTermsRequestSchema))
    body: AcceptTermsRequest,
    @Req() req: Request & { user?: User },
    @Res({ passthrough: true }) res: Response,
  ): Promise<TermsStatus> {
    if (!this.agreement.isAcceptedBy(body.version)) {
      throw new TermsVersionMismatchError(this.agreement.currentVersion);
    }

    if (req.user) {
      await this.record.execute(req.user.id, body.version);
    } else {
      await this.pending.issue(res, body.version);
    }

    return { version: this.agreement.currentVersion, accepted: true };
  }
}
