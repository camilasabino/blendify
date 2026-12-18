import {
  AccountDeletionRefusedError,
  runDeleteAccountCommand,
} from './delete-account.command';

async function main(): Promise<void> {
  const output = await runDeleteAccountCommand(
    process.argv.slice(2),
    process.env,
  );
  process.stdout.write(`${JSON.stringify(output)}\n`);
  if (output.cachePurged === false) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  // Driver messages can quote the query, and with it the account identifier.
  const reason =
    error instanceof AccountDeletionRefusedError
      ? error.message
      : `Account deletion failed (${error instanceof Error ? error.name : typeof error}); check the account with a dry run`;
  process.stderr.write(`${reason}\n`);
  process.exitCode = 1;
});
