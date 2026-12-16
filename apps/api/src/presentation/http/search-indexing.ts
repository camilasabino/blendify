import type { NextFunction, Request, Response } from 'express';

export function preventSearchIndexing(
  _request: Request,
  response: Response,
  next: NextFunction,
): void {
  response.setHeader('X-Robots-Tag', 'noindex');
  next();
}
