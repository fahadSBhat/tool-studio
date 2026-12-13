import { Module } from '@nestjs/common';
import { ProcessorModule } from '../processor/processor.module';
import { getAppModules } from './app.common';

const modules = getAppModules();
modules.imports.push(ProcessorModule);

@Module(modules)
export class WorkerModule {}
