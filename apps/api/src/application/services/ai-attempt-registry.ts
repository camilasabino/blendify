import { Injectable } from '@nestjs/common';

export type AiAttemptRun = {
  signal: AbortSignal;
  close: () => void;
};

/**
 * The Create with AI attempts running in this process. A cancelled attempt is
 * remembered until its session expires, so a cancellation that arrives before
 * the attempt starts still applies to it.
 */
@Injectable()
export class AiAttemptRegistry {
  private readonly running = new Map<string, AbortController>();
  private readonly cancelledUntil = new Map<string, number>();

  open(token: string, attemptId: string): AiAttemptRun {
    const key = attemptKey(token, attemptId);
    const controller = new AbortController();
    if (this.cancelledUntil.has(key)) {
      controller.abort();
    }
    this.running.set(key, controller);

    return {
      signal: controller.signal,
      close: () => {
        if (this.running.get(key) === controller) {
          this.running.delete(key);
        }
      },
    };
  }

  cancel(token: string, attemptId: string, sessionExpiresAt: number): void {
    this.forgetExpired();
    const key = attemptKey(token, attemptId);
    this.cancelledUntil.set(key, sessionExpiresAt);
    this.running.get(key)?.abort();
  }

  private forgetExpired(): void {
    const now = Date.now();
    for (const [key, until] of this.cancelledUntil) {
      if (until <= now) {
        this.cancelledUntil.delete(key);
      }
    }
  }
}

function attemptKey(token: string, attemptId: string): string {
  return `${token}\u0000${attemptId}`;
}
