import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '../auth/auth.decorators';
import { HealthService } from './health.service';

@Controller({ version: '1', path: 'health' })
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  /** 200 when the database and Redis answer, 503 otherwise. Used by container health checks. */
  @Public()
  @Get()
  async check() {
    const status = await this.healthService.getStatus();
    if (status.status !== 'ok') {
      throw new ServiceUnavailableException(status);
    }
    return status;
  }
}
