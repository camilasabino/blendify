import { Inject, Injectable } from '@nestjs/common';
import { withGenerationCancelled } from '@/domain/ai/ai-session';
import {
  AI_SESSION_REPOSITORY,
  type AiSessionRepositoryPort,
} from '@/domain/repositories/ai-session.repository.port';
import { AiAttemptRegistry } from '@/application/services/ai-attempt-registry';
import {
  findReadableAiSession,
  remainingTtlMs,
} from '@/application/services/ai-session-access';

export interface CancelAiAttemptCommand {
  token: string;
  userId: string | null;
  attemptId: string;
}

/**
 * Cancels one generation or refinement attempt. Cancelling an attempt that
 * already finished, or that is not the current one, changes nothing.
 */
@Injectable()
export class CancelAiAttemptUseCase {
  constructor(
    @Inject(AI_SESSION_REPOSITORY)
    private readonly sessions: AiSessionRepositoryPort,
    private readonly attempts: AiAttemptRegistry,
  ) {}

  async execute(command: CancelAiAttemptCommand): Promise<void> {
    const { token, userId, attemptId } = command;
    const session = await findReadableAiSession(this.sessions, token, userId);

    try {
      if (
        session.execution?.status === 'generating' &&
        session.execution.attemptId === attemptId
      ) {
        // Conditional on the attempt, so a completion that won stays.
        await this.sessions.saveGenerationOutcome(
          token,
          withGenerationCancelled(session, new Date()),
          attemptId,
          remainingTtlMs(session),
        );
      }
    } finally {
      this.attempts.cancel(token, attemptId, Date.parse(session.expiresAt));
    }
  }
}
