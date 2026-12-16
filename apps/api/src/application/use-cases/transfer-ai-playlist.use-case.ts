import { Inject, Injectable } from '@nestjs/common';
import {
  currentDestination,
  withTransferPrepared,
  type AiSession,
} from '@/domain/ai/ai-session';
import { AiSessionError } from '@/domain/errors/ai-session.error';
import { TransferError } from '@/domain/errors/transfer.error';
import {
  AI_SESSION_REPOSITORY,
  type AiSessionRepositoryPort,
} from '@/domain/repositories/ai-session.repository.port';
import {
  PLAYLIST_TRANSFER_GATEWAY,
  type PlaylistTransferGateway,
} from '@/domain/repositories/playlist-transfer.gateway.port';
import {
  hasSamePositions,
  partialPositions,
  selectTracks,
  type TrackOccurrenceRef,
} from '@/domain/playlist/track-selection';
import type { TransferPlaylist } from '@/domain/transfer/transfer-playlist';
import { PlaylistName } from '@/domain/value-objects/playlist-name.vo';
import {
  findReadableAiSession,
  remainingTtlMs,
  requireGeneratedResult,
} from '@/application/services/ai-session-access';
import {
  logAiDiagnostic,
  traceAiOperation,
  type AiOperationTrace,
} from '@/application/services/ai-observability';
import { DestinationLease } from '@/application/services/destination-lease';
import { toAiTransferPlaylist } from '@/application/services/ai-transfer-playlist';
import {
  DESTINATION_LEASE_MS,
  DESTINATION_LEASE_RENEW_INTERVAL_MS,
} from '@/application/services/destination-lease.policy';
import type { AiSessionCommandResult } from './create-ai-session.use-case';

export interface TransferAiPlaylistCommand {
  token: string;
  userId: string | null;
  name: string;
  trackSelection?: TrackOccurrenceRef[];
}

@Injectable()
export class TransferAiPlaylistUseCase {
  constructor(
    @Inject(AI_SESSION_REPOSITORY)
    private readonly sessions: AiSessionRepositoryPort,
    @Inject(PLAYLIST_TRANSFER_GATEWAY)
    private readonly gateway: PlaylistTransferGateway,
  ) {}

  execute(command: TransferAiPlaylistCommand): Promise<AiSessionCommandResult> {
    return traceAiOperation('destination_transfer', (trace) =>
      this.transferTraced(command, trace),
    );
  }

  private async transferTraced(
    command: TransferAiPlaylistCommand,
    trace: AiOperationTrace,
  ): Promise<AiSessionCommandResult> {
    const session = await this.find(command);
    if (command.userId !== null) {
      throw AiSessionError.destinationUnavailable();
    }
    const requested = transferPlaylistOf(session, command);
    if (hasPreparedTransfer(session, requested.positions)) {
      trace.record('reused');
      return { token: command.token, session };
    }
    requireNoPendingRefinement(session);

    const claimId = await this.sessions.acquireDestinationClaim(
      command.token,
      DESTINATION_LEASE_MS,
    );
    if (!claimId) {
      throw AiSessionError.destinationInProgress();
    }

    const lease = new DestinationLease(
      {
        renew: (ttlMs) =>
          this.sessions.renewDestinationClaim(command.token, claimId, ttlMs),
        release: () =>
          this.sessions.releaseDestinationClaim(command.token, claimId),
      },
      {
        leaseMs: DESTINATION_LEASE_MS,
        renewIntervalMs: DESTINATION_LEASE_RENEW_INTERVAL_MS,
      },
      (event) => logAiDiagnostic('destination_transfer', event),
    );
    try {
      const current = await this.find(command);
      const { playlist, positions } = transferPlaylistOf(current, command);
      if (hasPreparedTransfer(current, positions)) {
        trace.record('reused');
        return { token: command.token, session: current };
      }
      requireNoPendingRefinement(current);

      const transfer = await this.gateway.createTransfer(playlist);
      if (lease.isLost) {
        throw AiSessionError.destinationInProgress();
      }
      const prepared = withTransferPrepared(
        current,
        {
          transfer: {
            url: transfer.url,
            expiresAt: transfer.expiresAt.toISOString(),
            trackCount: transfer.trackCount,
          },
          positions,
        },
        new Date(),
      );
      await this.saveIfUnchanged(command, prepared, current);
      trace.record('transfer_prepared', {
        trackCount: playlist.tracks.length,
      });
      return { token: command.token, session: prepared };
    } finally {
      await lease.release();
    }
  }

  private find(command: { token: string; userId: string | null }) {
    return findReadableAiSession(this.sessions, command.token, command.userId);
  }

  private async saveIfUnchanged(
    command: TransferAiPlaylistCommand,
    prepared: AiSession,
    current: AiSession,
  ): Promise<void> {
    const ttlMs = remainingTtlMs(current);
    if (ttlMs <= 0) {
      throw AiSessionError.notFound();
    }
    if (
      await this.sessions.saveIfUnchanged(
        command.token,
        prepared,
        current.updatedAt,
        ttlMs,
      )
    ) {
      return;
    }
    requireNoPendingRefinement(await this.find(command));
    throw AiSessionError.destinationSuperseded();
  }
}

function transferPlaylistOf(
  session: AiSession,
  request: { name: string; trackSelection?: TrackOccurrenceRef[] },
): { playlist: TransferPlaylist; positions: number[] | undefined } {
  const result = requireGeneratedResult(session);
  const { tracks, positions } = selectTracks(
    result.playlist.tracks,
    request.trackSelection,
  );
  const playlist = toAiTransferPlaylist(
    result,
    PlaylistName.create(request.name).getValue(),
    tracks,
  );
  if (!playlist) {
    throw TransferError.playlistRejected();
  }
  return {
    playlist,
    positions: partialPositions(positions, result.playlist.tracks.length),
  };
}

function requireNoPendingRefinement(session: AiSession): void {
  if (session.pendingRefinement !== null) {
    throw AiSessionError.destinationBlockedByRefinement();
  }
}

function hasPreparedTransfer(
  session: AiSession,
  positions: readonly number[] | undefined,
): boolean {
  const destination = currentDestination(session, new Date());
  if (destination === null) {
    return false;
  }
  if (destination.status !== 'transfer_prepared') {
    throw AiSessionError.destinationUnavailable();
  }
  return destination.positions && positions
    ? hasSamePositions(destination.positions, positions)
    : destination.positions === positions;
}
