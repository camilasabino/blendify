import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  BulkLibraryRequestSchema,
  PlaylistLibraryQuerySchema,
  type PlaylistLibraryQuery,
} from '@blendify/contracts';
import type { z } from 'zod';
import { JwtAuthGuard } from '@/infrastructure/auth/jwt-auth.guard';
import { ListLibraryPlaylistsUseCase } from '@/application/use-cases/list-library-playlists.use-case';
import { CheckPublicationAvailabilityUseCase } from '@/application/use-cases/check-publication-availability.use-case';
import { GetPlaylistDetailUseCase } from '@/application/use-cases/get-playlist-detail.use-case';
import { RemovePlaylistFromLibraryUseCase } from '@/application/use-cases/remove-playlist-from-library.use-case';
import { RemovePublicationUseCase } from '@/application/use-cases/remove-publication.use-case';
import { BulkLibraryUseCase } from '@/application/use-cases/bulk-library.use-case';
import { GetPlaylistCoverUseCase } from '@/application/use-cases/get-playlist-cover.use-case';
import { CurrentUser } from '@/presentation/decorators/current-user.decorator';
import { ZodValidationPipe } from '@/presentation/pipes/zod-validation.pipe';
import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import { User } from '@/domain/user/user.entity';

type BulkRequest = z.output<typeof BulkLibraryRequestSchema>;

@ApiTags('playlists')
@ApiCookieAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/playlists')
export class PlaylistsController {
  constructor(
    private readonly library: ListLibraryPlaylistsUseCase,
    private readonly availability: CheckPublicationAvailabilityUseCase,
    private readonly detail: GetPlaylistDetailUseCase,
    private readonly remove: RemovePlaylistFromLibraryUseCase,
    private readonly removePublication: RemovePublicationUseCase,
    private readonly bulk: BulkLibraryUseCase,
    private readonly cover: GetPlaylistCoverUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List saved Blendify playlists' })
  list(
    @CurrentUser() user: User,
    @Query(new ZodValidationPipe(PlaylistLibraryQuerySchema))
    query: PlaylistLibraryQuery,
  ) {
    return this.library.execute(user.id, {
      limit: query.limit,
      offset: query.offset,
      q: query.q,
    });
  }

  @Post('availability')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Check whether saved publications are still in Spotify',
  })
  checkAvailability(@CurrentUser() user: User) {
    return this.availability.execute(user.id);
  }

  @Post('bulk')
  @ApiOperation({ summary: 'Run a bulk action on saved playlists' })
  bulkLibrary(
    @CurrentUser() user: User,
    @Body(new ZodValidationPipe(BulkLibraryRequestSchema)) body: BulkRequest,
  ) {
    return this.bulk.execute(user.id, body.action, body.playlistIds);
  }

  @Get(':id/cover')
  @Header('Content-Type', 'image/jpeg')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Original Blendify cover for a saved playlist' })
  async getCover(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<StreamableFile> {
    try {
      const image = await this.cover.execute(user.id, id);
      return new StreamableFile(image);
    } catch (error) {
      if (
        error instanceof BusinessRuleError &&
        error.code === 'PLAYLIST_NOT_FOUND'
      ) {
        throw new NotFoundException();
      }
      throw error;
    }
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a saved creation and its local recipe' })
  getDetail(@CurrentUser() user: User, @Param('id') id: string) {
    return this.detail.execute(user.id, id);
  }

  @Post(':id/publication/remove')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Remove a publication from the Spotify library',
  })
  removeFromSpotify(@CurrentUser() user: User, @Param('id') id: string) {
    return this.removePublication.execute(user.id, id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remove a saved creation from Blendify' })
  async deletePlaylist(@CurrentUser() user: User, @Param('id') id: string) {
    await this.remove.execute(user.id, id);
    return { ok: true as const };
  }
}
