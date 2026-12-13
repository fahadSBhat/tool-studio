import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { TasksModule } from '../processor/tasks.module';
import { getAppModules } from './app.common';

const modules = getAppModules();
modules.imports.push(ScheduleModule.forRoot(), TasksModule);

@Module(modules)
export class CronModule {}
