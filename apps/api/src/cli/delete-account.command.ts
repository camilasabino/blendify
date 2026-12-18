import { ConfigService } from '@nestjs/config';
import {
  DeleteAccountOnRequestUseCase,
  type AccountDeletionReport,
  type AccountSelector,
} from '@/application/use-cases/delete-account-on-request.use-case';
import { DeleteAccountUseCase } from '@/application/use-cases/delete-account.use-case';
import {
  parseTokenEncryptionKey,
  TOKEN_ENCRYPTION_KEY,
} from '@/config/token-encryption.config';
import type { UserDataCachePort } from '@/domain/repositories/user-data-cache.port';
import { RedisCacheService } from '@/infrastructure/cache/redis-cache.service';
import { RedisConnection } from '@/infrastructure/cache/redis-connection';
import { PrismaPlaylistRepository } from '@/infrastructure/persistence/prisma-playlist.repository';
import { PrismaService } from '@/infrastructure/persistence/prisma.service';
import { PrismaUserRepository } from '@/infrastructure/persistence/prisma-user.repository';
import { TokenCipher } from '@/infrastructure/security/token-cipher';

const USAGE =
  'Usage: delete-account (--account-id=<id> | --spotify-id=<id>) [--dry-run | --confirm]';
const SELECTOR_ARGUMENT = /^--(account-id|spotify-id)=(\S+)$/;
const MODE_ARGUMENTS = ['--dry-run', '--confirm'];

export class AccountDeletionRefusedError extends Error {}

export type DeleteAccountCommand = {
  selector: AccountSelector;
  confirm: boolean;
};

export type DeleteAccountOutput = AccountDeletionReport & {
  mode: 'dry-run' | 'confirm';
  cachePurged?: boolean;
};

export function parseDeleteAccountCommand(
  argv: readonly string[],
): DeleteAccountCommand {
  const modes = argv.filter((argument) => MODE_ARGUMENTS.includes(argument));
  const selectors = argv.flatMap((argument) => {
    const match = SELECTOR_ARGUMENT.exec(argument);
    return match ? [{ flag: match[1], value: match[2] }] : [];
  });
  if (
    selectors.length !== 1 ||
    modes.length > 1 ||
    argv.length !== selectors.length + modes.length
  ) {
    throw new AccountDeletionRefusedError(USAGE);
  }

  const [{ flag, value }] = selectors;
  return {
    selector:
      flag === 'account-id' ? { accountId: value } : { spotifyId: value },
    confirm: modes[0] === '--confirm',
  };
}

export async function runDeleteAccountCommand(
  argv: readonly string[],
  env: Record<string, string | undefined>,
): Promise<DeleteAccountOutput> {
  const command = parseDeleteAccountCommand(argv);
  const { databaseUrl, redisUrl, cipher } = readEnvironment(env);

  const prisma = new PrismaService({ datasourceUrl: databaseUrl });
  const connection = new RedisConnection(
    new ConfigService({ REDIS_URL: redisUrl }),
  );
  try {
    await connection.onModuleInit();
    if (!connection.isReady()) {
      throw new AccountDeletionRefusedError(
        'Redis is unreachable; nothing was deleted',
      );
    }
    await prisma.onModuleInit();

    const users = new PrismaUserRepository(prisma, cipher);
    const purge = trackedPurge(connection);
    const report = await new DeleteAccountOnRequestUseCase(
      users,
      new PrismaPlaylistRepository(prisma),
      new DeleteAccountUseCase(users, purge.cache),
    ).execute(command);

    return {
      mode: command.confirm ? 'confirm' : 'dry-run',
      ...report,
      ...(report.deleted ? { cachePurged: purge.succeeded() } : {}),
    };
  } finally {
    await connection.onModuleDestroy();
    await prisma.onModuleDestroy();
  }
}

function readEnvironment(env: Record<string, string | undefined>) {
  const databaseUrl = env.DATABASE_URL?.trim();
  const redisUrl = env.REDIS_URL?.trim();
  const encryptionKey = env[TOKEN_ENCRYPTION_KEY];
  if (!databaseUrl || !redisUrl || !encryptionKey?.trim()) {
    throw new AccountDeletionRefusedError(
      `DATABASE_URL, REDIS_URL and ${TOKEN_ENCRYPTION_KEY} are required; nothing was deleted`,
    );
  }

  return {
    databaseUrl,
    redisUrl,
    cipher: new TokenCipher(
      parseTokenEncryptionKey(encryptionKey, TOKEN_ENCRYPTION_KEY),
    ),
  };
}

// The use case and the cache both tolerate a failed purge silently, which an
// operator who has to report a deletion cannot.
function trackedPurge(connection: RedisConnection) {
  const redis = new RedisCacheService(connection);
  let succeeded = false;
  const cache: UserDataCachePort = {
    async purgeOwner(owner) {
      if (!connection.isReady()) {
        throw new Error('Redis is not ready');
      }
      await redis.purgeOwner(owner);
      succeeded = true;
    },
  };
  return { cache, succeeded: () => succeeded };
}
