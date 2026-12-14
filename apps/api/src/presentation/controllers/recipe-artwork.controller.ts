import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  RecipeArtworkRequestSchema,
  type RecipeArtwork,
  type RecipeArtworkRequest,
} from '@blendify/contracts';
import { LookupRecipeArtworkUseCase } from '@/application/use-cases/lookup-recipe-artwork.use-case';
import { JwtAuthGuard } from '@/infrastructure/auth/jwt-auth.guard';
import { ZodValidationPipe } from '@/presentation/pipes/zod-validation.pipe';
import { RateLimit } from '@/presentation/request-limits/rate-limit.guard';

@ApiTags('catalog')
@ApiCookieAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/catalog')
export class RecipeArtworkController {
  constructor(private readonly artwork: LookupRecipeArtworkUseCase) {}

  @Post('artwork')
  @HttpCode(HttpStatus.OK)
  @RateLimit('search')
  @ApiOperation({
    summary: 'Spotify artwork for recipe seeds already selected by id',
  })
  lookup(
    @Body(new ZodValidationPipe(RecipeArtworkRequestSchema))
    body: RecipeArtworkRequest,
  ): Promise<RecipeArtwork> {
    return this.artwork.execute(body);
  }
}
