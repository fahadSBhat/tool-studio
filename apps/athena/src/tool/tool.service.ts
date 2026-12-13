import {
  clampValue,
  codeManifestSchema,
  evaluateSpec,
  numericInputs,
  outputsOf,
  validateCodeRecord,
  verifySpec,
  type CodeManifest,
  type ToolSpec,
  type Values,
} from '@studio/daedalus';
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { and, count, desc, eq, gte, inArray, isNull, ne } from 'drizzle-orm';
import { AGENT_ENGINES, GENERATOR_BY_ENGINE, MODEL_GENERATORS } from '../agent/agent.contract';
import type { AgentEngineId, RunMetrics } from '../agent/agent.contract';
import type { Base, Plan } from '../agent/agent.schemas';
import { AgentService } from '../agent/agent.service';
import { DatabaseService } from '../database/database.service';
import { handleDatabaseError } from '../exceptions';
import type { AuthUser } from '../user/user.types';
import {
  MAX_BUILDS_PER_DAY_GUEST,
  MAX_BUILDS_PER_DAY_MEMBER,
  MAX_RECORDS_PER_AUTHOR_PER_TOOL,
  MAX_RECORD_WRITES_PER_MINUTE,
  MAX_TOOLS_GUEST,
  MAX_TOOLS_MEMBER,
} from './tool.constants';
import { firstFailure, settleEngines, succeeded } from './tool.compare';
import type { EngineOutcome } from './tool.compare';
import type {
  BuildToolDto,
  CompareToolDto,
  CreateRecordDto,
  ListRecordsQuery,
  PlanToolDto,
} from './tool.dto';
import { toolRecords, toolVersions, tools } from './tool.entity';
import type { Tool, ToolVersion } from './tool.entity';
import { authorNameOf, diffSummary } from './tool.utility';

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

/** Everything a new version stores, whichever kind it is. */
type VersionContent =
  | { kind: 'SPEC'; spec: ToolSpec }
  | { kind: 'CODE'; source: string; compiled: string; manifest: CodeManifest };

type NewVersion = VersionContent & {
  prompt: string;
  summary: string;
  generator: string;
  restoredFrom?: number;
};

const headline = (content: VersionContent) =>
  content.kind === 'SPEC'
    ? {
        title: content.spec.title,
        tagline: content.spec.tagline ?? null,
        category: content.spec.category,
        storeMode: content.spec.store.mode,
      }
    : {
        title: content.manifest.title,
        tagline: content.manifest.tagline ?? null,
        category: content.manifest.category,
        storeMode: content.manifest.storage ? 'manual' : 'off',
      };

const versionValues = (content: VersionContent) =>
  content.kind === 'SPEC'
    ? { kind: 'SPEC' as const, spec: content.spec, source: null, compiled: null, manifest: null }
    : {
        kind: 'CODE' as const,
        spec: null,
        source: content.source,
        compiled: content.compiled,
        manifest: content.manifest,
      };

const tooMany = (message: string) => new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);

/** What a change is called in the version history: a diff for form tools, the plan's summary otherwise. */
const refineSummary = (base: Base | null, content: VersionContent, plan: Plan | undefined) =>
  content.kind === 'SPEC' && base?.tier === 'SPEC'
    ? diffSummary(base.spec, content.spec)
    : (plan?.summary ?? 'Updated the tool').slice(0, 300);

type BuiltContent = { content: VersionContent; metrics: RunMetrics };

/** One entry per engine, in a fixed order: the saved version and what it cost, or why it failed. */
const comparisonResults = (
  outcomes: EngineOutcome<BuiltContent>[],
  rows: Map<AgentEngineId, ToolVersion>,
) =>
  outcomes.map((outcome) =>
    outcome.ok
      ? {
          engine: outcome.engine,
          version: rows.get(outcome.engine) ?? null,
          metrics: outcome.value.metrics,
        }
      : { engine: outcome.engine, error: outcome.message, metrics: outcome.metrics ?? null },
  );

@Injectable()
export class ToolService {
  private readonly logger = new Logger(ToolService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly agent: AgentService,
  ) {}

  /** Intake and plan: returns questions, an unsupported message, or the plan to approve. */
  async plan(user: AuthUser, dto: PlanToolDto) {
    try {
      const base = dto.toolId ? await this.latestBase(user, dto.toolId) : null;
      const { outcome, trace, metrics } = await this.agent.plan(
        { prompt: dto.prompt, answers: dto.answers, base, style: dto.style },
        dto.engine,
      );
      return { ...outcome, trace, metrics };
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'tool.plan');
    }
  }

  async create(user: AuthUser, dto: BuildToolDto) {
    try {
      await this.assertUnderToolLimit(user);
      const { content, metrics } = await this.generate(user, dto, null);
      const head = headline(content);
      return await this.database.db.transaction(async (tx) => {
        const [tool] = await tx
          .insert(tools)
          .values({ ownerId: user.id, ...head, kind: content.kind, latestVersion: 1 })
          .returning();
        if (!tool) throw new Error('Tool insert returned no row');
        const [version] = await tx
          .insert(toolVersions)
          .values({
            toolId: tool.id,
            number: 1,
            ...versionValues(content),
            prompt: dto.prompt,
            changeSummary: (dto.plan?.summary ?? 'First version').slice(0, 300),
            generator: GENERATOR_BY_ENGINE[dto.engine],
            createdBy: user.id,
          })
          .returning();
        return { tool, version, metrics };
      });
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'tool.create');
    }
  }

  async list(user: AuthUser, { limit, offset }: { limit: number; offset: number }) {
    try {
      const items = await this.database.db
        .select()
        .from(tools)
        .where(and(eq(tools.ownerId, user.id), ne(tools.status, 'DELETED')))
        .orderBy(desc(tools.updatedAt))
        .limit(limit)
        .offset(offset);
      return { items, limit, offset };
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'tool.list');
    }
  }

  async get(user: AuthUser, id: string) {
    try {
      const tool = await this.ownedTool(user, id);
      const version = await this.versionOf(tool.id, tool.latestVersion);
      return { tool, version };
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'tool.get');
    }
  }

  async rename(user: AuthUser, id: string, title: string) {
    try {
      await this.ownedTool(user, id);
      const [tool] = await this.database.db
        .update(tools)
        .set({ title })
        .where(eq(tools.id, id))
        .returning();
      return tool;
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'tool.rename');
    }
  }

  async remove(user: AuthUser, id: string): Promise<void> {
    try {
      await this.ownedTool(user, id);
      await this.database.db
        .update(tools)
        .set({ status: 'DELETED', deletedAt: new Date() })
        .where(eq(tools.id, id));
    } catch (error) {
      handleDatabaseError(error, this.logger, 'tool.remove');
    }
  }

  async listVersions(user: AuthUser, id: string) {
    try {
      await this.ownedTool(user, id);
      const items = await this.database.db
        .select({
          number: toolVersions.number,
          kind: toolVersions.kind,
          prompt: toolVersions.prompt,
          changeSummary: toolVersions.changeSummary,
          restoredFrom: toolVersions.restoredFrom,
          generator: toolVersions.generator,
          createdAt: toolVersions.createdAt,
        })
        .from(toolVersions)
        .where(eq(toolVersions.toolId, id))
        .orderBy(desc(toolVersions.number));
      return { items };
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'tool.listVersions');
    }
  }

  async getVersion(user: AuthUser, id: string, number: number) {
    try {
      await this.ownedTool(user, id);
      return await this.versionOf(id, number);
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'tool.getVersion');
    }
  }

  async refine(user: AuthUser, id: string, dto: BuildToolDto) {
    try {
      const tool = await this.ownedTool(user, id);
      const current = await this.versionOf(id, tool.latestVersion);
      const base = baseOf(current);
      const { content, metrics } = await this.generate(user, dto, base);
      const saved = await this.appendVersion(user, tool, {
        ...content,
        prompt: dto.prompt,
        summary: refineSummary(base, content, dto.plan),
        generator: GENERATOR_BY_ENGINE[dto.engine],
      });
      return { ...saved, metrics };
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'tool.refine');
    }
  }

  /**
   * Builds a new tool with every engine at once, from the same plan, and saves each result as a version
   * (version 1 is LangGraph's, version 2 is ADK's) so they can be compared side by side. If one engine
   * fails the other's result is still saved and the failure is reported; if all fail it answers like a
   * single failed build.
   */
  async compareCreate(user: AuthUser, dto: CompareToolDto) {
    try {
      await this.assertUnderToolLimit(user);
      await this.assertUnderBuildLimit(user, AGENT_ENGINES.length);
      const outcomes = await settleEngines((engine) => this.buildContent({ ...dto, engine }, null));
      const built = succeeded(outcomes);
      const first = built[0];
      if (!first) throw firstFailure(outcomes);
      return await this.database.db.transaction(async (tx) => {
        const [tool] = await tx
          .insert(tools)
          .values({
            ownerId: user.id,
            ...headline(first.value.content),
            kind: first.value.content.kind,
            latestVersion: built.length,
          })
          .returning();
        if (!tool) throw new Error('Tool insert returned no row');
        const rows = new Map<AgentEngineId, ToolVersion>();
        for (const [index, outcome] of built.entries()) {
          const [version] = await tx
            .insert(toolVersions)
            .values({
              toolId: tool.id,
              number: index + 1,
              ...versionValues(outcome.value.content),
              prompt: dto.prompt,
              changeSummary: (dto.plan?.summary ?? 'First version').slice(0, 300),
              generator: GENERATOR_BY_ENGINE[outcome.engine],
              createdBy: user.id,
            })
            .returning();
          if (!version) throw new Error('Version insert returned no row');
          rows.set(outcome.engine, version);
        }
        return { tool, results: comparisonResults(outcomes, rows) };
      });
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'tool.compareCreate');
    }
  }

  /** The same comparison for a change: both engines start from the tool's latest version. */
  async compareRefine(user: AuthUser, id: string, dto: CompareToolDto) {
    try {
      const tool = await this.ownedTool(user, id);
      const base = baseOf(await this.versionOf(id, tool.latestVersion));
      await this.assertUnderBuildLimit(user, AGENT_ENGINES.length);
      const outcomes = await settleEngines((engine) => this.buildContent({ ...dto, engine }, base));
      const built = succeeded(outcomes);
      if (built.length === 0) throw firstFailure(outcomes);
      const saved = await this.appendVersions(
        user,
        tool,
        built.map((outcome) => ({
          ...outcome.value.content,
          prompt: dto.prompt,
          summary: refineSummary(base, outcome.value.content, dto.plan),
          generator: GENERATOR_BY_ENGINE[outcome.engine],
        })),
      );
      const rows = new Map(built.map((outcome, index) => [outcome.engine, saved.versions[index]!]));
      return { tool: saved.tool, results: comparisonResults(outcomes, rows) };
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'tool.compareRefine');
    }
  }

  /** Copies an older version forward as a new version. History is never edited. */
  async restore(user: AuthUser, id: string, number: number) {
    try {
      const tool = await this.ownedTool(user, id);
      const old = await this.versionOf(id, number);
      const content = contentOf(old);
      if (!content) throw new UnprocessableEntityException('That version cannot be restored');
      return await this.appendVersion(user, tool, {
        ...content,
        prompt: old.prompt,
        summary: `Restored version ${number}`,
        generator: old.generator,
        restoredFrom: number,
      });
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'tool.restore');
    }
  }

  /**
   * Saves one result. The record belongs to this person and this tool only: it is stored under their id
   * and the tool's id, and every read and delete filters on both.
   */
  async createRecord(user: AuthUser, id: string, dto: CreateRecordDto) {
    try {
      const tool = await this.ownedTool(user, id);
      const version = await this.versionOf(id, tool.latestVersion);
      await this.assertUnderRecordLimits(user, id);

      let collection: string;
      let data: Record<string, unknown>;
      if (version.kind === 'CODE') {
        if (dto.inputs || dto.extra || !dto.data) {
          throw new BadRequestException('Send the saved fields as "data"');
        }
        const manifest = codeManifestSchema.safeParse(version.manifest);
        if (!manifest.success)
          throw new UnprocessableEntityException('This tool has an invalid manifest');
        const checked = validateCodeRecord(manifest.data, dto.data);
        if (!checked.ok) {
          throw new BadRequestException({
            statusCode: 400,
            error: 'Bad Request',
            message: 'Validation failed',
            issues: checked.issues.map((issue) => ({ path: issue.path, message: issue.message })),
          });
        }
        collection = manifest.data.storage?.collection ?? 'records';
        data = checked.data;
      } else {
        if (dto.data) throw new BadRequestException('Send "inputs" and "extra" for this tool');
        const verified = verifySpec(version.spec);
        if (!verified.spec) throw new UnprocessableEntityException('This tool has an invalid spec');
        const spec = verified.spec;
        if (spec.store.mode === 'off') {
          throw new BadRequestException('This tool does not save results');
        }
        // Never trust client outputs: clamp the inputs and recompute everything here.
        const inputs: Values = {};
        for (const field of spec.fields) {
          inputs[field.key] = clampValue(field, dto.inputs?.[field.key]);
        }
        const outputs = outputsOf(spec, evaluateSpec(spec, inputs));
        const extra: Values = {};
        for (const field of spec.store.extra) {
          extra[field.key] = clampValue(field, dto.extra?.[field.key]);
        }
        collection = spec.store.collection;
        data = {};
        if (spec.store.save.includes('inputs')) data.inputs = numericOrText(spec, inputs);
        if (spec.store.save.includes('outputs')) data.outputs = outputs;
        if (spec.store.extra.length > 0) data.extra = extra;
      }

      const [record] = await this.database.db
        .insert(toolRecords)
        .values({
          toolId: id,
          versionNumber: version.number,
          collection,
          authorId: user.id,
          authorName: authorNameOf(user),
          data,
        })
        .returning();
      return record;
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'tool.createRecord');
    }
  }

  async listRecords(user: AuthUser, id: string, { limit, offset }: ListRecordsQuery) {
    try {
      await this.ownedTool(user, id);
      const items = await this.database.db
        .select()
        .from(toolRecords)
        .where(
          and(
            eq(toolRecords.toolId, id),
            eq(toolRecords.authorId, user.id),
            isNull(toolRecords.deletedAt),
          ),
        )
        .orderBy(desc(toolRecords.seq))
        .limit(limit)
        .offset(offset);
      return { items, limit, offset };
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'tool.listRecords');
    }
  }

  async removeRecord(user: AuthUser, id: string, recordId: string): Promise<void> {
    try {
      await this.ownedTool(user, id);
      // The author filter is in the query, so another person's record looks exactly like a missing one.
      const [record] = await this.database.db
        .select()
        .from(toolRecords)
        .where(
          and(
            eq(toolRecords.id, recordId),
            eq(toolRecords.toolId, id),
            eq(toolRecords.authorId, user.id),
            isNull(toolRecords.deletedAt),
          ),
        )
        .limit(1);
      if (!record) throw new NotFoundException('Saved result not found');
      if (record.authorId !== user.id) throw new ForbiddenException();
      await this.database.db
        .update(toolRecords)
        .set({ deletedAt: new Date() })
        .where(eq(toolRecords.id, recordId));
    } catch (error) {
      handleDatabaseError(error, this.logger, 'tool.removeRecord');
    }
  }

  // ---- helpers ----

  /** Builds a new version's content with the agent, after the daily build limit. */
  private async generate(
    user: AuthUser,
    dto: BuildToolDto,
    base: Base | null,
  ): Promise<{ content: VersionContent; metrics: RunMetrics }> {
    await this.assertUnderBuildLimit(user);
    return this.buildContent(dto, base);
  }

  /** Builds content with the engine the request names. The caller has already checked the daily limit. */
  private async buildContent(
    dto: BuildToolDto,
    base: Base | null,
  ): Promise<{ content: VersionContent; metrics: RunMetrics }> {
    const input = {
      prompt: dto.prompt,
      answers: dto.answers,
      plan: dto.plan ?? null,
    };
    if (dto.tier === 'CODE') {
      const built = await this.agent.buildCode({ ...input, base, style: dto.style }, dto.engine);
      this.logger.log(`code tool built with ${built.repairs} repair(s) (${dto.engine})`);
      return {
        content: {
          kind: 'CODE',
          source: built.source,
          compiled: built.compiled,
          manifest: built.manifest,
        },
        metrics: built.metrics,
      };
    }
    const built = await this.agent.build(
      { ...input, base: base?.tier === 'SPEC' ? base.spec : null },
      dto.engine,
    );
    this.logger.log(`spec tool built with ${built.repairs} repair(s) (${dto.engine})`);
    return { content: { kind: 'SPEC', spec: built.spec }, metrics: built.metrics };
  }

  /** 404 for missing, deleted or someone else's tool, so ids never leak. */
  private async ownedTool(user: AuthUser, id: string): Promise<Tool> {
    const [tool] = await this.database.db
      .select()
      .from(tools)
      .where(and(eq(tools.id, id), eq(tools.ownerId, user.id), ne(tools.status, 'DELETED')))
      .limit(1);
    if (!tool) throw new NotFoundException('Tool not found');
    return tool;
  }

  private async latestBase(user: AuthUser, id: string): Promise<Base | null> {
    const tool = await this.ownedTool(user, id);
    return baseOf(await this.versionOf(id, tool.latestVersion));
  }

  private async versionOf(toolId: string, number: number): Promise<ToolVersion> {
    const [version] = await this.database.db
      .select()
      .from(toolVersions)
      .where(and(eq(toolVersions.toolId, toolId), eq(toolVersions.number, number)))
      .limit(1);
    if (!version) throw new NotFoundException('Version not found');
    return version;
  }

  private async assertUnderToolLimit(user: AuthUser): Promise<void> {
    const [{ total } = { total: 0 }] = await this.database.db
      .select({ total: count() })
      .from(tools)
      .where(and(eq(tools.ownerId, user.id), ne(tools.status, 'DELETED')));
    const max = user.kind === 'GUEST' ? MAX_TOOLS_GUEST : MAX_TOOLS_MEMBER;
    if (total >= max) throw new BadRequestException('You have reached the tool limit');
  }

  /** Every model-built version costs tokens, so each person gets a daily allowance. Restores are free. */
  private async assertUnderBuildLimit(user: AuthUser, builds = 1): Promise<void> {
    const [{ total } = { total: 0 }] = await this.database.db
      .select({ total: count() })
      .from(toolVersions)
      .where(
        and(
          eq(toolVersions.createdBy, user.id),
          inArray(toolVersions.generator, MODEL_GENERATORS),
          isNull(toolVersions.restoredFrom),
          gte(toolVersions.createdAt, new Date(Date.now() - DAY_MS)),
        ),
      );
    const max = user.kind === 'GUEST' ? MAX_BUILDS_PER_DAY_GUEST : MAX_BUILDS_PER_DAY_MEMBER;
    // A comparison builds once per engine, so it needs that many builds left, not just one.
    if (total + builds > max) {
      throw tooMany('You have reached the daily limit for building tools. Try again tomorrow.');
    }
  }

  private async assertUnderRecordLimits(user: AuthUser, toolId: string): Promise<void> {
    const [{ recent } = { recent: 0 }] = await this.database.db
      .select({ recent: count() })
      .from(toolRecords)
      .where(
        and(
          eq(toolRecords.authorId, user.id),
          gte(toolRecords.createdAt, new Date(Date.now() - MINUTE_MS)),
        ),
      );
    if (recent >= MAX_RECORD_WRITES_PER_MINUTE) {
      throw tooMany('You are saving too quickly. Wait a moment and try again.');
    }
    const [{ total } = { total: 0 }] = await this.database.db
      .select({ total: count() })
      .from(toolRecords)
      .where(
        and(
          eq(toolRecords.toolId, toolId),
          eq(toolRecords.authorId, user.id),
          isNull(toolRecords.deletedAt),
        ),
      );
    if (total >= MAX_RECORDS_PER_AUTHOR_PER_TOOL) {
      throw new BadRequestException('You have reached the saved results limit for this tool');
    }
  }

  private async appendVersion(user: AuthUser, tool: Tool, input: NewVersion) {
    const { tool: updated, versions } = await this.appendVersions(user, tool, [input]);
    return { tool: updated, version: versions[0] };
  }

  /** Adds several versions in one step, numbered in order, so a comparison is saved all or nothing. */
  private async appendVersions(user: AuthUser, tool: Tool, inputs: NewVersion[]) {
    const last = inputs.at(-1);
    if (!last) throw new Error('There is nothing to save');
    return this.database.db.transaction(async (tx) => {
      const versions: ToolVersion[] = [];
      for (const [index, input] of inputs.entries()) {
        const [version] = await tx
          .insert(toolVersions)
          .values({
            toolId: tool.id,
            number: tool.latestVersion + 1 + index,
            ...versionValues(input),
            prompt: input.prompt,
            changeSummary: input.summary,
            generator: input.generator,
            restoredFrom: input.restoredFrom ?? null,
            createdBy: user.id,
          })
          .returning();
        if (!version) throw new Error('Version insert returned no row');
        versions.push(version);
      }
      const [updated] = await tx
        .update(tools)
        .set({
          latestVersion: tool.latestVersion + inputs.length,
          kind: last.kind,
          ...headline(last),
        })
        .where(and(eq(tools.id, tool.id), eq(tools.latestVersion, tool.latestVersion)))
        .returning();
      if (!updated) throw new BadRequestException('The tool changed while saving; try again');
      return { tool: updated, versions };
    });
  }
}

/** The stored content of a version, or null if its payload is missing or no longer valid. */
function contentOf(version: ToolVersion): VersionContent | null {
  if (version.kind === 'SPEC') {
    const verified = verifySpec(version.spec);
    return verified.spec ? { kind: 'SPEC', spec: verified.spec } : null;
  }
  const manifest = codeManifestSchema.safeParse(version.manifest);
  if (!manifest.success || version.source === null || version.compiled === null) return null;
  return {
    kind: 'CODE',
    source: version.source,
    compiled: version.compiled,
    manifest: manifest.data,
  };
}

function baseOf(version: ToolVersion): Base | null {
  const content = contentOf(version);
  if (!content) return null;
  return content.kind === 'SPEC'
    ? { tier: 'SPEC', spec: content.spec }
    : { tier: 'CODE', source: content.source, manifest: content.manifest };
}

function numericOrText(spec: ToolSpec, values: Values): Record<string, number | boolean | string> {
  const nums = numericInputs(spec, values);
  const out: Record<string, number | boolean | string> = {};
  for (const f of spec.fields) {
    out[f.key] =
      f.type === 'text'
        ? String(values[f.key] ?? '')
        : f.type === 'toggle'
          ? nums[f.key] === 1
          : (nums[f.key] ?? 0);
  }
  return out;
}
