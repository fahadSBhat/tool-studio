import { Controller, Delete, Get, HttpCode, Param, Put, Query } from '@nestjs/common';
import { Groups, Roles, Staff } from '../auth/auth.decorators';
import { GROUPS } from '../constants';
import { ZodValidationPipe } from '../pipes';
import { uuidSchema } from '../utilities/schemas';
import { USER_ROLES } from '@studio/themis';
import { listUsersQuerySchema, userGroupParamsSchema } from './user.dto';
import type { ListUsersQuery, UserGroupParams } from './user.dto';
import { UserService } from './user.service';

/** Admin tools for user accounts. Sign-up and sign-in live in the auth feature. */
@Controller({ version: '1', path: 'admin/users' })
@Roles(USER_ROLES.admin)
@Staff()
@Groups(GROUPS.superAdmin, GROUPS.usersAdmin, GROUPS.usersViewer)
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get()
  list(@Query(new ZodValidationPipe(listUsersQuerySchema)) query: ListUsersQuery) {
    return this.userService.list(query);
  }

  @Get(':id')
  getById(@Param('id', new ZodValidationPipe(uuidSchema)) id: string) {
    return this.userService.getAuthUserOrFail(id);
  }

  @Put(':id/groups/:groupId')
  @Groups(GROUPS.superAdmin, GROUPS.usersAdmin)
  @HttpCode(204)
  async addToGroup(@Param(new ZodValidationPipe(userGroupParamsSchema)) params: UserGroupParams) {
    await this.userService.addToGroup(params.id, params.groupId);
  }

  @Delete(':id/groups/:groupId')
  @Groups(GROUPS.superAdmin, GROUPS.usersAdmin)
  @HttpCode(204)
  async removeFromGroup(
    @Param(new ZodValidationPipe(userGroupParamsSchema)) params: UserGroupParams,
  ) {
    await this.userService.removeFromGroup(params.id, params.groupId);
  }
}
