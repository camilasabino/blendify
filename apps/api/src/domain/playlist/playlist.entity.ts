import type {
  PlaylistGeneration,
  PlaylistKind,
  PlaylistSeedDto,
} from '@blendify/contracts';
import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import { Track } from '@/domain/track/track.entity';
import { PlaylistName } from '@/domain/value-objects/playlist-name.vo';
import { MAX_TRACKS } from '@/domain/constants';

export const PLAYLIST_AVAILABILITY = [
  'available',
  'absent',
  'not_found',
  'unknown',
] as const;

export type PlaylistAvailability = (typeof PLAYLIST_AVAILABILITY)[number];

export interface PlaylistProps {
  id: string;
  userId: string;
  name: PlaylistName;
  description: string;
  spotifyId?: string;
  spotifyUrl?: string;
  seeds: PlaylistSeedDto[];
  generation: PlaylistGeneration;
  availability: PlaylistAvailability;
  availabilityCheckedAt: Date | null;
  hasCover: boolean;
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
  private _spotifyId?: string;
  private _spotifyUrl?: string;
  private _availability: PlaylistAvailability;
  private _availabilityCheckedAt: Date | null;
  private _hasCover: boolean;
  private readonly _trackCount: number;
  private readonly _totalDurationMs: number;
  private _updatedAt: Date;

  readonly id: string;
  readonly userId: string;
  readonly name: PlaylistName;
  readonly description: string;
  readonly seeds: readonly PlaylistSeedDto[];
  readonly generation: PlaylistGeneration;
  readonly createdAt: Date;
  readonly tracks: readonly Track[];

  private constructor(props: PlaylistProps, tracks: readonly Track[]) {
    this.id = props.id;
    this.userId = props.userId;
    this.name = props.name;
    this.description = props.description;
    this._spotifyId = props.spotifyId;
    this._spotifyUrl = props.spotifyUrl;
    this.seeds = structuredClone(props.seeds);
    this.tracks = [...tracks];
    this._trackCount = props.trackCount;
    this.generation = structuredClone(props.generation);
    this._availability = props.availability;
    this._availabilityCheckedAt = props.availabilityCheckedAt;
    this._hasCover = props.hasCover;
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
        availability: 'available',
        availabilityCheckedAt: now,
        hasCover: false,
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

  get spotifyId(): string | undefined {
    return this._spotifyId;
  }

  get spotifyUrl(): string | undefined {
    return this._spotifyUrl;
  }

  get kind(): PlaylistKind {
    return this.generation.kind;
  }

  get availability(): PlaylistAvailability {
    return this._availability;
  }

  get availabilityCheckedAt(): Date | null {
    return this._availabilityCheckedAt;
  }

  get hasCover(): boolean {
    return this._hasCover;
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

  linkToSpotify(spotifyId: string, spotifyUrl: string): void {
    this._spotifyId = spotifyId;
    this._spotifyUrl = spotifyUrl;
    this.touch();
  }

  refreshPublicationUrl(spotifyUrl: string): void {
    if (this._spotifyUrl === spotifyUrl) {
      return;
    }
    this._spotifyUrl = spotifyUrl;
    this.touch();
  }

  recordPublication(input: {
    state: PlaylistAvailability;
    checkedAt: Date;
    spotifyUrl?: string;
  }): void {
    this._availability = input.state;
    this._availabilityCheckedAt = input.checkedAt;
    if (input.spotifyUrl && input.spotifyUrl !== this._spotifyUrl) {
      this._spotifyUrl = input.spotifyUrl;
    }
    this.touch();
  }

  private touch(): void {
    this._updatedAt = new Date();
  }
}
