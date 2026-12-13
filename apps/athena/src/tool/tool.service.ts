import {
  clampValue,
  evaluateSpec,
  numericInputs,
  outputsOf,
  verifySpec,
  type ToolSpec,
  type Values,
} from '@studio/daedalus';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { and, count, desc, eq, isNull, ne } from 'drizzle-orm';
import { AgentService } from '../agent/agent.service';
import { DatabaseService } from '../database/database.service';
import { handleDatabaseError } from '../exceptions';
import type { AuthUser } from '../user/user.types';
import {
  MAX_RECORDS_PER_AUTHOR_PER_TOOL,
  MAX_TOOLS_GUEST,
  MAX_TOOLS_MEMBER,
} from './tool.constants';
import type { CreateRecordDto, ListRecordsQuery, PlanToolDto, BuildToolDto } from './tool.dto';
import { toolRecords, toolVersions, tools } from './tool.entity';
import type { Tool, ToolVersion } from './tool.entity';
import { authorNameOf, diffSummary } from './tool.utility';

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
      const base = dto.toolId ? await this.latestSpec(user, dto.toolId) : null;
      const { outcome, trace } = await this.agent.plan({
        prompt: dto.prompt,
        answers: dto.answers,
        base,
      });
      return { ...outcome, trace };
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'tool.plan');
    }
  }

  async create(user: AuthUser, dto: BuildToolDto) {
    try {
      await this.assertUnderToolLimit(user);
      const { spec, repairs } = await this.agent.build({
        prompt: dto.prompt,
        answers: dto.answers,
        plan: dto.plan ?? null,
        base: null,
      });
      const generated = {
        spec,
        generator: 'gemini',
        summary: (dto.plan?.summary ?? 'First version').slice(0, 300),
      };
      this.logger.log(`tool created with ${repairs} repair(s)`);
      return await this.database.db.transaction(async (tx) => {
        const [tool] = await tx
          .insert(tools)
          .values({
            ownerId: user.id,
            title: spec.title,
            tagline: spec.tagline ?? null,
            category: spec.category,
            kind: 'SPEC',
            storeMode: spec.store.mode,
            latestVersion: 1,
          })
          .returning();
        if (!tool) throw new Error('Tool insert returned no row');
        const [version] = await tx
          .insert(toolVersions)
          .values({
            toolId: tool.id,
            number: 1,
            kind: 'SPEC',
            spec,
            prompt: dto.prompt,
            changeSummary: generated.summary,
            generator: generated.generator,
            createdBy: user.id,
          })
          .returning();
        return { tool, version };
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
      const base = current.spec as ToolSpec | null;
      const { spec } = await this.agent.build({
        prompt: dto.prompt,
        answers: dto.answers,
        plan: dto.plan ?? null,
        base,
      });
      return await this.appendVersion(user, tool, {
        kind: 'SPEC',
        spec,
        prompt: dto.prompt,
        summary: diffSummary(base, spec),
        generator: 'gemini',
      });
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'tool.refine');
    }
  }

  /** Copies an older version forward as a new version. History is never edited. */
  async restore(user: AuthUser, id: string, number: number) {
    try {
      const tool = await this.ownedTool(user, id);
      const old = await this.versionOf(id, number);
      return await this.appendVersion(user, tool, {
        kind: old.kind,
        spec: old.spec as ToolSpec | null,
        source: old.source,
        prompt: old.prompt,
        summary: `Restored version ${number}`,
        generator: old.generator,
        restoredFrom: number,
      });
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'tool.restore');
    }
  }

  async createRecord(user: AuthUser, id: string, dto: CreateRecordDto) {
    try {
      const tool = await this.ownedTool(user, id);
      const version = await this.versionOf(id, tool.latestVersion);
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
      const data: Record<string, unknown> = {};
      if (spec.store.save.includes('inputs')) data.inputs = numericOrText(spec, inputs);
      if (spec.store.save.includes('outputs')) data.outputs = outputs;
      if (spec.store.extra.length > 0) data.extra = extra;

      const [{ total } = { total: 0 }] = await this.database.db
        .select({ total: count() })
        .from(toolRecords)
        .where(
          and(
            eq(toolRecords.toolId, id),
            eq(toolRecords.authorId, user.id),
            isNull(toolRecords.deletedAt),
          ),
        );
      if (total >= MAX_RECORDS_PER_AUTHOR_PER_TOOL) {
        throw new BadRequestException('You have reached the saved results limit for this tool');
      }

      const [record] = await this.database.db
        .insert(toolRecords)
        .values({
          toolId: id,
          versionNumber: version.number,
          collection: spec.store.collection,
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
      const [record] = await this.database.db
        .select()
        .from(toolRecords)
        .where(
          and(
            eq(toolRecords.id, recordId),
            eq(toolRecords.toolId, id),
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

  private async latestSpec(user: AuthUser, id: string): Promise<ToolSpec | null> {
    const tool = await this.ownedTool(user, id);
    const version = await this.versionOf(id, tool.latestVersion);
    return version.spec as ToolSpec | null;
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

  private async appendVersion(
    user: AuthUser,
    tool: Tool,
    input: {
      kind: 'SPEC' | 'CODE';
      spec?: ToolSpec | null;
      source?: string | null;
      prompt: string;
      summary: string;
      generator: string;
      restoredFrom?: number;
    },
  ) {
    return this.database.db.transaction(async (tx) => {
      const number = tool.latestVersion + 1;
      const [version] = await tx
        .insert(toolVersions)
        .values({
          toolId: tool.id,
          number,
          kind: input.kind,
          spec: input.spec ?? null,
          source: input.source ?? null,
          prompt: input.prompt,
          changeSummary: input.summary,
          generator: input.generator,
          restoredFrom: input.restoredFrom ?? null,
          createdBy: user.id,
        })
        .returning();
      const title = input.spec?.title ?? tool.title;
      const [updated] = await tx
        .update(tools)
        .set({
          latestVersion: number,
          kind: input.kind,
          title,
          tagline: input.spec?.tagline ?? tool.tagline,
          category: input.spec?.category ?? tool.category,
          storeMode: input.spec?.store.mode ?? tool.storeMode,
        })
        .where(and(eq(tools.id, tool.id), eq(tools.latestVersion, tool.latestVersion)))
        .returning();
      if (!updated) throw new BadRequestException('The tool changed while saving; try again');
      return { tool: updated, version };
    });
  }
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
