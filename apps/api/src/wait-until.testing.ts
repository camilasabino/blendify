const POLL_INTERVAL_MS = 10;
const DEFAULT_TIMEOUT_MS = 5_000;

export async function waitUntil(
  condition: () => boolean,
  description: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > deadline) {
      throw new Error(`Timed out waiting for ${description}`);
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}
