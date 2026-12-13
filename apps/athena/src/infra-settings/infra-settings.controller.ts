import { USER_ROLES } from '@studio/themis';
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
import { Groups, Public, Roles, Staff } from '../auth/auth.decorators';
import { GROUPS } from '../constants';
import { ZodValidationPipe } from '../pipes';
import { paginationQuerySchema, uuidSchema } from '../utilities/schemas';
import type { PaginationQuery } from '../utilities/schemas';
import { createInfraSettingSchema, updateInfraSettingSchema } from './infra-settings.dto';
import type { CreateInfraSettingDto, UpdateInfraSettingDto } from './infra-settings.dto';
import { InfraSettingsService } from './infra-settings.service';

/** Settings flagged `isPublic`, readable without signing in. */
@Controller({ version: '1', path: 'infra-settings' })
export class InfraSettingsController {
  constructor(private readonly infraSettingsService: InfraSettingsService) {}

  @Public()
  @Get('public')
  getPublic() {
    return this.infraSettingsService.getPublic();
  }
}

@Controller({ version: '1', path: 'admin/infra-settings' })
@Roles(USER_ROLES.admin)
@Staff()
@Groups(GROUPS.superAdmin, GROUPS.infrasettingAdmin, GROUPS.infrasettingViewer)
export class InfraSettingsAdminController {
  constructor(private readonly infraSettingsService: InfraSettingsService) {}

  @Get()
  list(@Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQuery) {
    return this.infraSettingsService.list(query);
  }

  @Get(':id')
  findById(@Param('id', new ZodValidationPipe(uuidSchema)) id: string) {
    return this.infraSettingsService.findById(id);
  }

  @Post()
  @Groups(GROUPS.superAdmin, GROUPS.infrasettingAdmin)
  create(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(createInfraSettingSchema)) body: CreateInfraSettingDto,
  ) {
    return this.infraSettingsService.create(body, request.user.id);
  }

  @Patch(':id')
  @Groups(GROUPS.superAdmin, GROUPS.infrasettingAdmin)
  update(
    @Req() request: FastifyRequest,
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(updateInfraSettingSchema)) body: UpdateInfraSettingDto,
  ) {
    return this.infraSettingsService.update(id, body, request.user.id);
  }

  @Delete(':id')
  @Groups(GROUPS.superAdmin, GROUPS.infrasettingAdmin)
  @HttpCode(204)
  async remove(@Param('id', new ZodValidationPipe(uuidSchema)) id: string) {
    await this.infraSettingsService.remove(id);
  }
}
