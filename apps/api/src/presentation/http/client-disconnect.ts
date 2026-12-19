import type { Response } from 'express';
import { runCancellable } from '@/application/services/generation-cancellation';

/**
 * Cancels `run` when the connection closes before the response was fully
 * written. Only for work whose result cannot be recovered afterwards.
 */
export async function cancelOnClientDisconnect<T>(
  res: Response,
  run: () => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const abortIfUnfinished = () => {
    if (!res.writableFinished) {
      controller.abort();
    }
  };

  res.once('close', abortIfUnfinished);
  if (res.destroyed) {
    abortIfUnfinished();
  }
  try {
    return await runCancellable(controller.signal, run);
  } finally {
    res.off('close', abortIfUnfinished);
  }
}
