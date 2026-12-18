import Redis from 'ioredis';
import {
  lastFmPurgeTargets,
  parseLastFmPurgeCommand,
  purgeLastFmData,
} from '@/infrastructure/lastfm/lastfm-purge';

async function main(): Promise<void> {
  const command = parseLastFmPurgeCommand(process.argv.slice(2), process.env);
  const url = process.env.REDIS_URL?.trim();
  if (!url) {
    throw new Error('REDIS_URL is required');
  }

  const client = new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 1 });
  try {
    await client.connect();
    const namespaces = await purgeLastFmData(
      client,
      lastFmPurgeTargets(command.scope),
      command,
    );
    process.stdout.write(`${JSON.stringify({ ...command, namespaces })}\n`);
    if (!command.dryRun && namespaces.some(({ remaining }) => remaining > 0)) {
      process.exitCode = 1;
    }
  } finally {
    client.disconnect();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
