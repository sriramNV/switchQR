import { Controller, Get } from '@nestjs/common';
import { healthPath, type HealthResponse } from '@switchqr/shared';

@Controller()
export class HealthController {
  @Get(healthPath)
  check(): HealthResponse {
    return { status: 'ok' };
  }
}
