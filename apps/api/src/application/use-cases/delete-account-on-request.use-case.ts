import type { PlaylistRepositoryPort } from '@/domain/repositories/playlist.repository.port';
import type {
  AccountAuthorization,
  UserRepositoryPort,
} from '@/domain/repositories/user.repository.port';
import type { User } from '@/domain/user/user.entity';
import type { DeleteAccountUseCase } from './delete-account.use-case';

export type AccountSelector = { accountId: string } | { spotifyId: string };

export type AccountDeletionReport =
  | { found: false; deleted: false }
  | {
      found: true;
      accountId: string;
      authorization: AccountAuthorization;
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
    deletion?: { expected: AccountAuthorization };
  }): Promise<AccountDeletionReport> {
    const { selector, deletion } = input;
    const user = await this.find(selector);
    if (!user) {
      // Repeating a deletion completes a cache purge that failed the first time.
      if (deletion && 'accountId' in selector) {
        await this.deleteAccount.purgeCachedData(selector.accountId);
      }
      return { found: false, deleted: false };
    }

    const creations = await this.playlists.countByOwner(user.id);
    const authorization = (await this.users.findAuthorization(user.id)) ?? {
      status: 'none' as const,
    };
    const deleted = deletion
      ? await this.deleteAccount.executeIfAuthorizationIs(
          user.id,
          deletion.expected,
        )
      : false;

    return {
      found: true,
      accountId: user.id,
      authorization,
      disconnected: user.reconnectRequired,
      creations,
      deleted,
    };
  }

  private find(selector: AccountSelector): Promise<User | null> {
    return 'accountId' in selector
      ? this.users.findById(selector.accountId)
      : this.users.findBySpotifyId(selector.spotifyId);
  }
}
