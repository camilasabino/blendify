import type { PlaylistRepositoryPort } from '@/domain/repositories/playlist.repository.port';
import type { UserRepositoryPort } from '@/domain/repositories/user.repository.port';
import type { User } from '@/domain/user/user.entity';
import type { DeleteAccountUseCase } from './delete-account.use-case';

export type AccountSelector = { accountId: string } | { spotifyId: string };

export type AccountDeletionReport =
  | { found: false; deleted: false }
  | {
      found: true;
      disconnected: boolean;
      creations: number;
      deleted: boolean;
    };

export class DeleteAccountOnRequestUseCase {
  constructor(
    private readonly users: UserRepositoryPort,
    private readonly playlists: PlaylistRepositoryPort,
    private readonly deleteAccount: DeleteAccountUseCase,
  ) {}

  async execute(input: {
    selector: AccountSelector;
    confirm: boolean;
  }): Promise<AccountDeletionReport> {
    const user = await this.find(input.selector);
    if (!user) {
      return { found: false, deleted: false };
    }

    const creations = await this.playlists.countByOwner(user.id);
    if (input.confirm) {
      await this.deleteAccount.execute(user.id);
    }

    return {
      found: true,
      disconnected: user.reconnectRequired,
      creations,
      deleted: input.confirm,
    };
  }

  private find(selector: AccountSelector): Promise<User | null> {
    return 'accountId' in selector
      ? this.users.findById(selector.accountId)
      : this.users.findBySpotifyId(selector.spotifyId);
  }
}
