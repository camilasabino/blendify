import { Logger } from '@nestjs/common';
import type Redis from 'ioredis';
import { LastFmCache } from './lastfm-cache';

const HOUR_MS = 60 * 60 * 1000;

describe('LastFmCache without a working Redis', () => {
  const failing = {
    get: jest.fn().mockRejectedValue(new Error('lost')),
    eval: jest.fn().mockRejectedValue(new Error('lost')),
    zcard: jest.fn().mockRejectedValue(new Error('lost')),
  } as unknown as Redis;

  it.each([
    ['not ready', null],
    ['failing', failing],
  ])('keeps no copy of its own while Redis is %s', async (_, client) => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const store = new LastFmCache({ readyClient: () => client });

    await store.setJson('k1', 'value', HOUR_MS);

    await expect(store.getJson('k1')).resolves.toBeNull();
    await expect(store.takeStats()).resolves.toEqual({
      cacheBytes: null,
      cacheEntries: null,
      cacheEvictions: 0,
      cacheOversizedWrites: 0,
    });
    expect(warn.mock.calls.join()).not.toContain('k1');
    warn.mockRestore();
  });
});
