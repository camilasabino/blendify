export const testRedisUrl = process.env.REDIS_TEST_URL;

export function requireRedisForTests(): boolean {
  if (!testRedisUrl && process.env.REQUIRE_REDIS_TESTS === 'true') {
    throw new Error('REDIS_TEST_URL is required');
  }
  return Boolean(testRedisUrl);
}
