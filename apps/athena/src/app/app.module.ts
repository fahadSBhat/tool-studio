import { Module } from '@nestjs/common';
import { getAppModules } from './app.common';

@Module(getAppModules())
export class AppModule {}
