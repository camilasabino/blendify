import { Inject, Injectable } from '@nestjs/common';
import { selectPositions } from '@/domain/playlist/track-selection';
import {
  PLAYLIST_TRANSFER_GATEWAY,
  type PlaylistTransfer,
  type PlaylistTransferGateway,
} from '@/domain/repositories/playlist-transfer.gateway.port';
import { PlaylistTransferTokens } from '@/application/services/playlist-transfer-tokens.service';

@Injectable()
export class CreatePlaylistTransferUseCase {
  constructor(
    private readonly tokens: PlaylistTransferTokens,
    @Inject(PLAYLIST_TRANSFER_GATEWAY)
    private readonly gateway: PlaylistTransferGateway,
  ) {}

  execute(
    transferToken: string,
    trackPositions?: number[],
  ): Promise<PlaylistTransfer> {
    const playlist = this.tokens.verify(transferToken);
    const { tracks } = selectPositions(playlist.tracks, trackPositions);
    return this.gateway.createTransfer({ ...playlist, tracks });
  }
}
