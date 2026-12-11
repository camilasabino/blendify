export interface UserProps {
  id: string;
  spotifyId: string;
  displayName: string;
  imageUrl?: string;
  reconnectRequired?: boolean;
}

export class User {
  readonly id: string;
  readonly spotifyId: string;
  readonly displayName: string;
  readonly imageUrl?: string;
  readonly reconnectRequired: boolean;

  private constructor(props: UserProps) {
    this.id = props.id;
    this.spotifyId = props.spotifyId;
    this.displayName = props.displayName;
    this.imageUrl = props.imageUrl;
    this.reconnectRequired = props.reconnectRequired ?? false;
  }

  static create(props: UserProps): User {
    if (!props.id?.trim()) {
      throw new Error('User id is required');
    }
    if (!props.spotifyId?.trim()) {
      throw new Error('User Spotify id is required');
    }
    if (!props.displayName?.trim()) {
      throw new Error('User display name is required');
    }

    return new User({
      id: props.id.trim(),
      spotifyId: props.spotifyId.trim(),
      displayName: props.displayName.trim(),
      imageUrl: props.imageUrl?.trim() || undefined,
      reconnectRequired: props.reconnectRequired,
    });
  }
}
