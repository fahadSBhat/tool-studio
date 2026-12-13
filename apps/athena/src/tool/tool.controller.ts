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
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { ZodValidationPipe } from '../pipes';
import { paginationQuerySchema, uuidSchema } from '../utilities/schemas';
import type { PaginationQuery } from '../utilities/schemas';
import {
  createRecordSchema,
  createToolSchema,
  listRecordsQuerySchema,
  recordParamsSchema,
  refineToolSchema,
  renameToolSchema,
  versionParamsSchema,
} from './tool.dto';
import type {
  CreateRecordDto,
  CreateToolDto,
  ListRecordsQuery,
  RecordParams,
  RefineToolDto,
  RenameToolDto,
  VersionParams,
} from './tool.dto';
import { ToolService } from './tool.service';

/** A signed-in user's own tools. Guests and members both qualify; other users' tools are always 404. */
@Controller({ version: '1', path: 'tools' })
export class ToolController {
  constructor(private readonly toolService: ToolService) {}

  @Post()
  create(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(createToolSchema)) body: CreateToolDto,
  ) {
    return this.toolService.create(request.user, body.prompt);
  }

  @Get()
  list(
    @Req() request: FastifyRequest,
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQuery,
  ) {
    return this.toolService.list(request.user, query);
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
    @Body(new ZodValidationPipe(refineToolSchema)) body: RefineToolDto,
  ) {
    return this.toolService.refine(request.user, id, body.prompt);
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
