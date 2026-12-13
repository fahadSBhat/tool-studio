import { Module } from '@nestjs/common';

/** Scheduled tasks (`@Cron`) live here. Only the cron process imports this module. */
@Module({})
export class TasksModule {}
