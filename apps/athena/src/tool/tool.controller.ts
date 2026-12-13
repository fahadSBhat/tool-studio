import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { getRuntime } from '../agent/agent.compile';
import { ZodValidationPipe } from '../pipes';
import { paginationQuerySchema, uuidSchema } from '../utilities/schemas';
import type { PaginationQuery } from '../utilities/schemas';
import {
  createRecordSchema,
  buildToolSchema,
  compareToolSchema,
  planToolSchema,
  listRecordsQuerySchema,
  recordParamsSchema,
  renameToolSchema,
  versionParamsSchema,
} from './tool.dto';
import type {
  CreateRecordDto,
  BuildToolDto,
  CompareToolDto,
  PlanToolDto,
  ListRecordsQuery,
  RecordParams,
  RenameToolDto,
  VersionParams,
} from './tool.dto';
import { ToolService } from './tool.service';

/** A signed-in user's own tools. Guests and members both qualify; other users' tools are always 404. */
@Controller({ version: '1', path: 'tools' })
export class ToolController {
  constructor(private readonly toolService: ToolService) {}

  @Post('plan')
  plan(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(planToolSchema)) body: PlanToolDto,
  ) {
    return this.toolService.plan(request.user, body);
  }

  /** Builds a new tool with both engines from the same plan and saves each result as a version. */
  @Post('compare')
  compare(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(compareToolSchema)) body: CompareToolDto,
  ) {
    return this.toolService.compareCreate(request.user, body);
  }

  @Post()
  create(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(buildToolSchema)) body: BuildToolDto,
  ) {
    return this.toolService.create(request.user, body);
  }

  @Get()
  list(
    @Req() request: FastifyRequest,
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQuery,
  ) {
    return this.toolService.list(request.user, query);
  }

  /**
   * React and the UI kit for the sandbox page, bundled once. Declared before :id so it is not read as an id.
   *
   * It is checked on every load (an ETag from the bundle's hash, answered with 304 when nothing changed)
   * instead of cached for an hour: tools are compiled against exactly this bundle, so a browser holding
   * an older one would run a new tool without the parts it imports and show "could not start".
   */
  @Get('runtime')
  async runtime(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ js: string; hash: string } | undefined> {
    const runtime = await getRuntime();
    const etag = `"${runtime.hash}"`;
    void reply.header('Cache-Control', 'private, no-cache').header('ETag', etag);
    if (request.headers['if-none-match'] === etag) {
      void reply.status(304);
      return undefined;
    }
    return runtime;
  }

  @Get(':id')
  get(@Req() request: FastifyRequest, @Param('id', new ZodValidationPipe(uuidSchema)) id: string) {
    return this.toolService.get(request.user, id);
  }

  @Patch(':id')
  rename(
    @Req() request: FastifyRequest,
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(renameToolSchema)) body: RenameToolDto,
  ) {
    return this.toolService.rename(request.user, id, body.title);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Req() request: FastifyRequest,
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
  ) {
    await this.toolService.remove(request.user, id);
  }

  @Post(':id/refine')
  refine(
    @Req() request: FastifyRequest,
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(buildToolSchema)) body: BuildToolDto,
  ) {
    return this.toolService.refine(request.user, id, body);
  }

  /** The same comparison for a change: both engines start from the tool's latest version. */
  @Post(':id/compare')
  compareRefine(
    @Req() request: FastifyRequest,
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(compareToolSchema)) body: CompareToolDto,
  ) {
    return this.toolService.compareRefine(request.user, id, body);
  }

  @Get(':id/versions')
  listVersions(
    @Req() request: FastifyRequest,
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
  ) {
    return this.toolService.listVersions(request.user, id);
  }

  @Get(':id/versions/:number')
  getVersion(
    @Req() request: FastifyRequest,
    @Param(new ZodValidationPipe(versionParamsSchema)) params: VersionParams,
  ) {
    return this.toolService.getVersion(request.user, params.id, params.number);
  }

  @Post(':id/versions/:number/restore')
  restore(
    @Req() request: FastifyRequest,
    @Param(new ZodValidationPipe(versionParamsSchema)) params: VersionParams,
  ) {
    return this.toolService.restore(request.user, params.id, params.number);
  }

  @Post(':id/records')
  createRecord(
    @Req() request: FastifyRequest,
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(createRecordSchema)) body: CreateRecordDto,
  ) {
    return this.toolService.createRecord(request.user, id, body);
  }

  @Get(':id/records')
  listRecords(
    @Req() request: FastifyRequest,
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @Query(new ZodValidationPipe(listRecordsQuerySchema)) query: ListRecordsQuery,
  ) {
    return this.toolService.listRecords(request.user, id, query);
  }

  @Delete(':id/records/:recordId')
  @HttpCode(204)
  async removeRecord(
    @Req() request: FastifyRequest,
    @Param(new ZodValidationPipe(recordParamsSchema)) params: RecordParams,
  ) {
    await this.toolService.removeRecord(request.user, params.id, params.recordId);
  }
}
