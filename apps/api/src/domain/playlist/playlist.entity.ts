import type {
  PlaylistGeneration,
  PlaylistKind,
  PlaylistSeedDto,
} from '@blendify/contracts';
import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import { Track } from '@/domain/track/track.entity';
import { PlaylistName } from '@/domain/value-objects/playlist-name.vo';
import { MAX_TRACKS } from '@/domain/constants';
import { PlaylistStatus } from './playlist-status';

export interface PlaylistProps {
  id: string;
  userId: string;
  name: PlaylistName;
  description: string;
  spotifyId?: string;
  spotifyUrl?: string;
  seeds: PlaylistSeedDto[];
  generation: PlaylistGeneration;
  status: PlaylistStatus;
  trackCount: number;
  totalDurationMs: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface PlaylistCreateInput {
  id: string;
  userId: string;
  name: string;
  description?: string;
  seeds: PlaylistSeedDto[];
  tracks: Track[];
  generation: PlaylistGeneration;
}

export class Playlist {
  private _name: PlaylistName;
  private readonly _description: string;
  private _spotifyId?: string;
  private _spotifyUrl?: string;
  private _trackCount: number;
  private _status: PlaylistStatus;
  private _totalDurationMs: number;
  private _updatedAt: Date;

  readonly id: string;
  readonly userId: string;
  readonly seeds: readonly PlaylistSeedDto[];
  readonly generation: PlaylistGeneration;
  readonly createdAt: Date;
  readonly tracks: readonly Track[];

  private constructor(props: PlaylistProps, tracks: readonly Track[]) {
    this.id = props.id;
    this.userId = props.userId;
    this._name = props.name;
    this._description = props.description;
    this._spotifyId = props.spotifyId;
    this._spotifyUrl = props.spotifyUrl;
    this.seeds = structuredClone(props.seeds);
    this.tracks = [...tracks];
    this._trackCount = props.trackCount;
    this.generation = structuredClone(props.generation);
    this._status = props.status;
    this._totalDurationMs = props.totalDurationMs;
    this.createdAt = props.createdAt;
    this._updatedAt = props.updatedAt;
  }

  static create(input: PlaylistCreateInput): Playlist {
    if (input.seeds.length === 0) {
      throw new BusinessRuleError(
        'At least one seed is required.',
        'EMPTY_SEED_SELECTION',
      );
    }
    if (input.tracks.length > MAX_TRACKS) {
      throw BusinessRuleError.tooManyTracks(input.tracks.length);
    }

    const now = new Date();
    return new Playlist(
      {
        id: input.id,
        userId: input.userId,
        name: PlaylistName.create(input.name),
        description: input.description?.trim() ?? '',
        seeds: input.seeds,
        generation: input.generation,
        status: PlaylistStatus.PENDING,
        trackCount: input.tracks.length,
        totalDurationMs: input.tracks.reduce(
          (sum, track) => sum + track.durationMs,
          0,
        ),
        createdAt: now,
        updatedAt: now,
      },
      input.tracks,
    );
  }

  static rehydrate(props: PlaylistProps): Playlist {
    return new Playlist(props, []);
  }

  get name(): PlaylistName {
    return this._name;
  }

  get description(): string {
    return this._description;
  }

  get spotifyId(): string | undefined {
    return this._spotifyId;
  }

  get spotifyUrl(): string | undefined {
    return this._spotifyUrl;
  }

  get kind(): PlaylistKind {
    return this.generation.kind;
  }

  get status(): PlaylistStatus {
    return this._status;
  }

  get totalDurationMs(): number {
    return this._totalDurationMs;
  }

  get updatedAt(): Date {
    return this._updatedAt;
  }

  get trackCount(): number {
    return this._trackCount;
  }

  rename(name: string): void {
    this._name = PlaylistName.create(name);
    this.touch();
  }

  linkToSpotify(spotifyId: string, spotifyUrl: string): void {
    this._spotifyId = spotifyId;
    this._spotifyUrl = spotifyUrl;
    this.touch();
  }

  syncFromSpotify(snapshot: {
    name: string;
    url: string;
    trackCount: number;
    totalDurationMs: number;
  }): void {
    const safeName =
      snapshot.name.trim().slice(0, 100) || this._name.getValue();
    this._name = PlaylistName.create(safeName);
    this._spotifyUrl = snapshot.url;
    this._trackCount = Math.max(0, snapshot.trackCount);
    if (snapshot.totalDurationMs > 0 || snapshot.trackCount === 0) {
      this._totalDurationMs = snapshot.totalDurationMs;
    }
    this.touch();
  }

  markCompleted(): void {
    this._status = PlaylistStatus.COMPLETED;
    this.touch();
  }

  markFailed(): void {
    this._status = PlaylistStatus.FAILED;
    this.touch();
  }

  private touch(): void {
    this._updatedAt = new Date();
  }
}
