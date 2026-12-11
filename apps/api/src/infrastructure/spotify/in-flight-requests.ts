export class InFlightRequests {
  private readonly shared = new Map<string, Promise<unknown>>();
  private readonly queues = new Map<string, Promise<unknown>>();

  share<T>(key: string, run: () => Promise<T>): Promise<T> {
    const pending = this.shared.get(key) as Promise<T> | undefined;
    if (pending) {
      return pending;
    }
    const started = run().finally(() => this.shared.delete(key));
    this.shared.set(key, started);
    return started;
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
}
