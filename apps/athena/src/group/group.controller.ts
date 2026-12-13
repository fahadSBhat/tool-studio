import { USER_ROLES } from '@studio/themis';
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { Groups, Roles } from '../auth/auth.decorators';
import { GROUPS } from '../constants';
import { ZodValidationPipe } from '../pipes';
import { paginationQuerySchema, uuidSchema } from '../utilities/schemas';
import type { PaginationQuery } from '../utilities/schemas';
import { createGroupSchema, updateGroupSchema } from './group.dto';
import type { CreateGroupDto, UpdateGroupDto } from './group.dto';
import { GroupService } from './group.service';

/** Reference CRUD controller: versioned path, class-level RBAC, Zod on every input. */
@Controller({ version: '1', path: 'admin/groups' })
@Roles(USER_ROLES.admin)
@Groups(GROUPS.superAdmin)
export class GroupController {
  constructor(private readonly groupService: GroupService) {}

  @Get()
  list(@Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQuery) {
    return this.groupService.list(query);
  }

  @Get(':id')
  findById(@Param('id', new ZodValidationPipe(uuidSchema)) id: string) {
    return this.groupService.findById(id);
  }

  @Post()
  create(@Body(new ZodValidationPipe(createGroupSchema)) body: CreateGroupDto) {
    return this.groupService.create(body);
  }

  @Patch(':id')
  update(
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(updateGroupSchema)) body: UpdateGroupDto,
  ) {
    return this.groupService.update(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', new ZodValidationPipe(uuidSchema)) id: string) {
    await this.groupService.remove(id);
  }
}
