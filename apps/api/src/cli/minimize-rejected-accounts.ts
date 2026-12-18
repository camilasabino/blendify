import {
  MinimizationRefusedError,
  runMinimizeRejectedAccountsCommand,
} from './minimize-rejected-accounts.command';

async function main(): Promise<void> {
  const output = await runMinimizeRejectedAccountsCommand(
    process.argv.slice(2),
    process.env,
  );
  process.stdout.write(`${JSON.stringify(output)}\n`);
  if (output.mode === 'confirm' && output.remaining > 0) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  const reason =
    error instanceof MinimizationRefusedError
      ? error.message
      : `Minimization failed (${error instanceof Error ? error.name : typeof error}); run a dry run to see what is left`;
  process.stderr.write(`${reason}\n`);
  process.exitCode = 1;
});
