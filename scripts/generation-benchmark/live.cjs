'use strict';

const { loadApi } = require('./build.cjs');
const { runBenchmark } = require('./benchmark.cjs');

class SharedBudgetUnavailableError extends Error {
  constructor(message) {
    super(message);
    this.code = 'SHARED_BUDGET_UNAVAILABLE';
  }
}

/**
 * A run against the real providers. Its Last.fm calls count against the same
 * Redis budget as the API, and nothing is sent unless that budget answers.
 */
async function runLiveBenchmark(options) {
  const url = options.env.REDIS_URL?.trim();
  if (!url) {
    throw new SharedBudgetUnavailableError(
      'REDIS_URL is not set: live Last.fm calls need the shared request budget. Nothing was sent.',
    );
  }
  const { RedisConnection } = loadApi('infrastructure/cache/redis-connection');
  const { LastFmRequestBudget } = loadApi(
    'infrastructure/lastfm/lastfm-request-budget',
  );
  const connection = new RedisConnection({ get: () => url });
  try {
    await connection.onModuleInit();
    const budget = new LastFmRequestBudget(connection);
    if ((await budget.takeUsage()).windowRequests === null) {
      throw new SharedBudgetUnavailableError(
        'Redis is unavailable: the shared Last.fm budget cannot be enforced. Nothing was sent.',
      );
    }
    return await runBenchmark({
      ...options,
      createLastFmBudget: () => budget,
    });
  } finally {
    await connection.onModuleDestroy();
  }
}

module.exports = { runLiveBenchmark };
