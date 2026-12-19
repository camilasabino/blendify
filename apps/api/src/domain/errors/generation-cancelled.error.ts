import { DomainError } from './domain.error';

export class GenerationCancelledError extends DomainError {
  constructor() {
    super('This generation was cancelled.', 'GENERATION_CANCELLED');
    this.name = 'GenerationCancelledError';
  }
}
