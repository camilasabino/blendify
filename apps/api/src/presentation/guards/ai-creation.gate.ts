import { CanActivate, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readAiServiceSettings } from '@/config/ai-service.config';
import { AiInterpretationError } from '@/domain/errors/ai-interpretation.error';

@Injectable()
export class AiCreationGate implements CanActivate {
  private readonly enabled: boolean;

  constructor(config: ConfigService) {
    this.enabled =
      readAiServiceSettings((name) => config.get<string>(name)) !== null;
  }

  canActivate(): boolean {
    if (!this.enabled) {
      throw AiInterpretationError.unavailable();
    }
    return true;
  }
}
