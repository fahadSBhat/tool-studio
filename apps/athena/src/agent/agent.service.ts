import type { ToolSpec } from '@studio/daedalus';
import {
  BadGatewayException,
  Inject,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import type { Envs } from '../config/config';
import { InfraSettingsService } from '../infra-settings/infra-settings.service';
import { AGENT_CALLER, AI_MODELS_SETTING_KEY, CODE_TIER_SETTING_KEY } from './agent.constants';
import { AgentJsonError, runBuildGraph, runCodeBuildGraph, runPlanGraph } from './agent.graph';
import type { BuildRun, CodeBuildRun, CodeResult, JsonCaller, PlanRun } from './agent.graph';
import { createGeminiCaller } from './agent.model';
import type { ModelIds } from './agent.model';

const modelsSettingSchema = z.object({
  fast: z.string().min(1),
  strong: z.string().min(1),
});

/** Google API keys never belong in logs, even when a provider error echoes one back. */
export const redactKeys = (text: string) =>
  text.replace(/\b(?:AQ\.|AIza)[\w.-]{10,}/g, '[redacted-key]');

/** Runs the LangGraph planner and builder. All Gemini access goes through this class. */
@Injectable()
export class AgentService {
  private readonly logger = new Logger(AgentService.name);

  constructor(
    private readonly config: ConfigService<Envs, true>,
    private readonly infraSettings: InfraSettingsService,
    /** Tests provide a fake model under this token; production leaves it unset. */
    @Optional() @Inject(AGENT_CALLER) private readonly callOverride?: JsonCaller,
  ) {}

  async plan(input: Omit<PlanRun, 'codeEnabled'>) {
    return this.guard('plan', async () =>
      runPlanGraph(await this.caller(), { ...input, codeEnabled: await this.codeTierEnabled() }),
    );
  }

  async build(input: BuildRun): Promise<{ spec: ToolSpec; repairs: number; trace: string[] }> {
    const result = await this.guard('build', async () => runBuildGraph(await this.caller(), input));
    if (!result.spec) {
      this.logger.warn(`build failed verification after ${result.repairs} repair(s)`);
      throw new UnprocessableEntityException({
        statusCode: 422,
        error: 'Unprocessable Entity',
        message: 'The assistant could not build a valid tool from that request. Try rewording it.',
        issues: result.issues.slice(0, 5),
      });
    }
    return { spec: result.spec, repairs: result.repairs, trace: result.trace };
  }

  async buildCode(input: CodeBuildRun): Promise<CodeResult & { repairs: number; trace: string[] }> {
    if (!(await this.codeTierEnabled())) {
      throw new ServiceUnavailableException('Custom code tools are switched off right now.');
    }
    const result = await this.guard('buildCode', async () =>
      runCodeBuildGraph(await this.caller(), input),
    );
    if (!result.result) {
      this.logger.warn(`code build failed checks after ${result.repairs} repair(s)`);
      throw new UnprocessableEntityException({
        statusCode: 422,
        error: 'Unprocessable Entity',
        message:
          'The assistant could not build a working tool from that request. Try rewording it.',
        issues: result.issues.slice(0, 5),
      });
    }
    return { ...result.result, repairs: result.repairs, trace: result.trace };
  }

  /** Custom code is on unless an admin sets `tools.codeTierEnabled` to false. */
  async codeTierEnabled(): Promise<boolean> {
    const stored = (await this.infraSettings.findValuesByKeys([CODE_TIER_SETTING_KEY]))[
      CODE_TIER_SETTING_KEY
    ];
    return stored !== false;
  }

  /** Model ids come from `infra_settings` (key `ai.models`), with GEMINI_MODEL as a one-model fallback. */
  private async modelIds(): Promise<ModelIds> {
    const stored = (await this.infraSettings.findValuesByKeys([AI_MODELS_SETTING_KEY]))[
      AI_MODELS_SETTING_KEY
    ];
    const parsed = modelsSettingSchema.safeParse(stored);
    if (parsed.success) return parsed.data;
    const single = this.config.get('ai.model', { infer: true });
    if (single) return { fast: single, strong: single };
    throw new ServiceUnavailableException(
      'The AI models are not configured. An admin must set the "ai.models" setting.',
    );
  }

  private async caller(): Promise<JsonCaller> {
    if (this.callOverride) return this.callOverride;
    const apiKey = this.config.get('ai.apiKey', { infer: true });
    if (!apiKey) {
      throw new ServiceUnavailableException('The AI assistant is not configured on this server.');
    }
    return createGeminiCaller(apiKey, await this.modelIds());
  }

  /** Keeps provider and parsing details out of API responses. */
  private async guard<T>(step: string, run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (
        error instanceof ServiceUnavailableException ||
        error instanceof UnprocessableEntityException
      ) {
        throw error;
      }
      const reason = redactKeys(error instanceof Error ? error.message : String(error));
      this.logger.error(`agent ${step} failed: ${reason}`);
      if (error instanceof AgentJsonError || error instanceof z.ZodError) {
        throw new BadGatewayException('The assistant gave an unusable answer. Try again.');
      }
      throw new BadGatewayException('The assistant is not available right now. Try again.');
    }
  }
}
