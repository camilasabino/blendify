import {
  countRejectedProfiles,
  eraseRejectedProfiles,
} from '@/infrastructure/persistence/erased-profile';
import { PrismaService } from '@/infrastructure/persistence/prisma.service';

const USAGE = 'Usage: minimize-rejected-accounts [--dry-run | --confirm]';
const MODE_ARGUMENTS = ['--dry-run', '--confirm'];

export class MinimizationRefusedError extends Error {}

export type MinimizeRejectedAccountsOutput =
  | { mode: 'dry-run'; matching: number; erased: 0 }
  | { mode: 'confirm'; matching: number; erased: number; remaining: number };

export function parseMinimizeRejectedAccountsCommand(argv: readonly string[]): {
  confirm: boolean;
} {
  if (
    argv.length > 1 ||
    argv.some((argument) => !MODE_ARGUMENTS.includes(argument))
  ) {
    throw new MinimizationRefusedError(USAGE);
  }

  return { confirm: argv[0] === '--confirm' };
}

export async function runMinimizeRejectedAccountsCommand(
  argv: readonly string[],
  env: Record<string, string | undefined>,
): Promise<MinimizeRejectedAccountsOutput> {
  const { confirm } = parseMinimizeRejectedAccountsCommand(argv);
  const databaseUrl = env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new MinimizationRefusedError(
      'DATABASE_URL is required; nothing was changed',
    );
  }

  const prisma = new PrismaService({ datasourceUrl: databaseUrl });
  try {
    await prisma.onModuleInit();

    const matching = await countRejectedProfiles(prisma);
    if (!confirm) {
      return { mode: 'dry-run', matching, erased: 0 };
    }

    const erased = await eraseRejectedProfiles(prisma);
    const remaining = await countRejectedProfiles(prisma);

    return { mode: 'confirm', matching, erased, remaining };
  } finally {
    await prisma.onModuleDestroy();
  }
}
