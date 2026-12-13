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
import { AdkEngine } from './adk/adk.engine';
import { createGeminiFactory } from './adk/adk.model';
import type { ModelFactory } from './adk/adk.model';
import { DEFAULT_ENGINE } from './agent.contract';
import type { AgentEngine, AgentEngineId, RunMetrics } from './agent.contract';
import {
  ADK_ENGINE_SETTING_KEY,
  ADK_MODEL_FACTORY,
  AGENT_CALLER,
  AI_MODELS_SETTING_KEY,
  CODE_TIER_SETTING_KEY,
} from './agent.constants';
import { AgentJsonError } from './agent.graph';
import type { BuildRun, CodeBuildRun, CodeResult, JsonCaller, PlanRun } from './agent.graph';
import { LangGraphEngine } from './agent.langgraph';
import { createGeminiCaller } from './agent.model';
import type { ModelIds, UsageListener } from './agent.model';
import type { PlanOutcome } from './agent.schemas';

const modelsSettingSchema = z.object({
  fast: z.string().min(1),
  strong: z.string().min(1),
});

/** Google API keys never belong in logs, even when a provider error echoes one back. */
export const redactKeys = (text: string) =>
  text.replace(/\b(?:AQ\.|AIza)[\w.-]{10,}/g, '[redacted-key]');

/** Runs the planner and builder on LangGraph or Google ADK. All Gemini access goes through this class. */
@Injectable()
export class AgentService {
  private readonly logger = new Logger(AgentService.name);

  constructor(
    private readonly config: ConfigService<Envs, true>,
    private readonly infraSettings: InfraSettingsService,
    /** Tests provide a fake model under this token; production leaves it unset. */
    @Optional() @Inject(AGENT_CALLER) private readonly callOverride?: JsonCaller,
    /** Tests provide fake ADK models under this token; production leaves it unset. */
    @Optional() @Inject(ADK_MODEL_FACTORY) private readonly adkModelsOverride?: ModelFactory,
  ) {}

  async plan(
    input: Omit<PlanRun, 'codeEnabled'>,
    engine: AgentEngineId = DEFAULT_ENGINE,
  ): Promise<{ outcome: PlanOutcome; trace: string[]; metrics: RunMetrics }> {
    return this.guard('plan', async () => {
      const { outcome, metrics } = await (
        await this.engineFor(engine)
      ).plan({ ...input, codeEnabled: await this.codeTierEnabled() });
      return { outcome, trace: metrics.trace, metrics };
    });
  }

  async build(
    input: BuildRun,
    engine: AgentEngineId = DEFAULT_ENGINE,
  ): Promise<{ spec: ToolSpec; repairs: number; trace: string[]; metrics: RunMetrics }> {
    const result = await this.guard('build', async () =>
      (await this.engineFor(engine)).build(input),
    );
    if (!result.spec) {
      this.logger.warn(
        `build failed verification after ${result.metrics.repairs} repair(s) (${engine})`,
      );
      throw new UnprocessableEntityException({
        statusCode: 422,
        error: 'Unprocessable Entity',
        message: 'The assistant could not build a valid tool from that request. Try rewording it.',
        issues: result.issues.slice(0, 5),
        metrics: result.metrics,
      });
    }
    return {
      spec: result.spec,
      repairs: result.metrics.repairs,
      trace: result.metrics.trace,
      metrics: result.metrics,
    };
  }

  async buildCode(
    input: CodeBuildRun,
    engine: AgentEngineId = DEFAULT_ENGINE,
  ): Promise<CodeResult & { repairs: number; trace: string[]; metrics: RunMetrics }> {
    if (!(await this.codeTierEnabled())) {
      throw new ServiceUnavailableException('Custom code tools are switched off right now.');
    }
    const result = await this.guard('buildCode', async () =>
      (await this.engineFor(engine)).buildCode(input),
    );
    if (!result.result) {
      this.logger.warn(
        `code build failed checks after ${result.metrics.repairs} repair(s) (${engine})`,
      );
      throw new UnprocessableEntityException({
        statusCode: 422,
        error: 'Unprocessable Entity',
        message:
          'The assistant could not build a working tool from that request. Try rewording it.',
        issues: result.issues.slice(0, 5),
        metrics: result.metrics,
      });
    }
    return {
      ...result.result,
      repairs: result.metrics.repairs,
      trace: result.metrics.trace,
      metrics: result.metrics,
    };
  }

  /** Custom code is on unless an admin sets `tools.codeTierEnabled` to false. */
  async codeTierEnabled(): Promise<boolean> {
    return this.settingIsNotFalse(CODE_TIER_SETTING_KEY);
  }

  /** The ADK engine is on unless an admin sets `ai.adkEnabled` to false. */
  async adkEnabled(): Promise<boolean> {
    return this.settingIsNotFalse(ADK_ENGINE_SETTING_KEY);
  }

  private async settingIsNotFalse(key: string): Promise<boolean> {
    const stored = (await this.infraSettings.findValuesByKeys([key]))[key];
    return stored !== false;
  }

  private async engineFor(id: AgentEngineId): Promise<AgentEngine> {
    if (id === 'adk') {
      if (!(await this.adkEnabled())) {
        throw new ServiceUnavailableException('The Google ADK engine is switched off right now.');
      }
      return new AdkEngine(await this.adkModels());
    }
    return new LangGraphEngine((onUsage) => this.caller(onUsage));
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

  private apiKey(): string {
    const apiKey = this.config.get('ai.apiKey', { infer: true });
    if (!apiKey) {
      throw new ServiceUnavailableException('The AI assistant is not configured on this server.');
    }
    return apiKey;
  }

  private async caller(onUsage?: UsageListener): Promise<JsonCaller> {
    if (this.callOverride) return this.callOverride;
    return createGeminiCaller(this.apiKey(), await this.modelIds(), onUsage);
  }

  private async adkModels(): Promise<ModelFactory> {
    if (this.adkModelsOverride) return this.adkModelsOverride;
    return createGeminiFactory(this.apiKey(), await this.modelIds());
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
