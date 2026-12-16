import type { Request, Response } from 'express';
import { preventSearchIndexing } from './search-indexing';

describe('preventSearchIndexing', () => {
  it('marks the response noindex and continues the chain', () => {
    const setHeader = jest.fn();
    const next = jest.fn();

    preventSearchIndexing(
      {} as Request,
      { setHeader } as unknown as Response,
      next,
    );

    expect(setHeader).toHaveBeenCalledWith('X-Robots-Tag', 'noindex');
    expect(next).toHaveBeenCalledTimes(1);
  });
});
