import {
  currentCancellationSignal,
  holdUntilSettled,
  runCancellable,
  throwIfGenerationCancelled,
  unlessCancelled,
} from '@/application/services/generation-cancellation';

type SharedRead = {
  result: Promise<unknown>;
  abandoned: AbortController;
  waiting: number;
  pinned: boolean;
};

export class InFlightRequests {
  private readonly shared = new Map<string, SharedRead>();
  private readonly queues = new Map<string, Promise<unknown>>();

  /**
   * A shared read belongs to no single caller: it is cancelled only once every
   * caller waiting for it has cancelled.
   */
  async share<T>(key: string, run: () => Promise<T>): Promise<T> {
    throwIfGenerationCancelled();
    const pending = this.shared.get(key);
    const read =
      pending && !pending.abandoned.signal.aborted
        ? pending
        : this.start(key, run);

    const signal = currentCancellationSignal();
    if (!signal) {
      read.pinned = true;
      return read.result as Promise<T>;
    }

    read.waiting += 1;
    const leave = () => {
      read.waiting -= 1;
      if (read.waiting === 0 && !read.pinned) {
        read.abandoned.abort();
      }
    };
    signal.addEventListener('abort', leave, { once: true });
    try {
      return await unlessCancelled(read.result as Promise<T>);
    } finally {
      signal.removeEventListener('abort', leave);
      // Nobody else holds a slot for a read its last caller has left.
      if (read.abandoned.signal.aborted) {
        void holdUntilSettled(read.result);
      }
    }
  }

  queue<T>(key: string, run: () => Promise<T>): Promise<T> {
    const result = (this.queues.get(key) ?? Promise.resolve()).then(run);
    const settled = result
      .catch(() => undefined)
      .then(() => {
        if (this.queues.get(key) === settled) {
          this.queues.delete(key);
        }
      });
    this.queues.set(key, settled);
    return result;
  }

  private start<T>(key: string, run: () => Promise<T>): SharedRead {
    const abandoned = new AbortController();
    const result = runCancellable(abandoned.signal, async () => run()).finally(
      () => {
        if (this.shared.get(key)?.abandoned === abandoned) {
          this.shared.delete(key);
        }
      },
    );
    const read: SharedRead = { result, abandoned, waiting: 0, pinned: false };
    this.shared.set(key, read);
    return read;
  }
}
