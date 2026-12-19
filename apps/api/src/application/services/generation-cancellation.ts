import { AsyncLocalStorage } from 'node:async_hooks';
import { GenerationCancelledError } from '@/domain/errors/generation-cancelled.error';

type CancellationScope = {
  signal: AbortSignal;
  outstanding: Set<Promise<void>>;
};

const scope = new AsyncLocalStorage<CancellationScope>();

/** A cancelled run settles only after the requests it already sent have. */
export async function runCancellable<T>(
  signal: AbortSignal,
  run: () => Promise<T>,
): Promise<T> {
  const outstanding = new Set<Promise<void>>();
  try {
    return await scope.run({ signal, outstanding }, run);
  } finally {
    if (signal.aborted) {
      await Promise.all(outstanding);
    }
  }
}

/**
 * Registers a sent request, so that a cancelled run keeps its concurrency slot
 * while any of them is still in flight.
 */
export function holdUntilSettled<T>(request: Promise<T>): Promise<T> {
  const outstanding = scope.getStore()?.outstanding;
  if (outstanding) {
    const settled: Promise<void> = request.then(forget, forget);
    function forget(): void {
      outstanding?.delete(settled);
    }
    outstanding.add(settled);
  }
  return request;
}

export function currentCancellationSignal(): AbortSignal | undefined {
  return scope.getStore()?.signal;
}

export function isGenerationCancelled(): boolean {
  return currentCancellationSignal()?.aborted === true;
}

export function throwIfGenerationCancelled(): void {
  if (isGenerationCancelled()) {
    throw new GenerationCancelledError();
  }
}

/** Stops waiting on cancellation. The awaited work itself is not interrupted. */
export function unlessCancelled<T>(wait: Promise<T>): Promise<T> {
  const signal = currentCancellationSignal();
  if (!signal) {
    return wait;
  }

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new GenerationCancelledError());
    const stopListening = () => signal.removeEventListener('abort', onAbort);
    if (signal.aborted) {
      onAbort();
    } else {
      signal.addEventListener('abort', onAbort, { once: true });
    }
    wait.then(
      (value) => {
        stopListening();
        resolve(value);
      },
      (error: unknown) => {
        stopListening();
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}
