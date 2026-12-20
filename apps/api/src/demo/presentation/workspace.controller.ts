import {
  Body,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Inject,
  Patch,
  Req,
  Res,
} from '@nestjs/common';
import {
  workspacePath,
  workspaceProfilePath,
  type DemoProfile,
  type WorkspaceResponse,
} from '@switchqr/shared';
import type { Request, Response } from 'express';
import { WorkspaceConflictError } from '../domain/errors.js';
import { WorkspaceService } from '../application/workspace.service.js';
import { DemoSessionStore } from '../infrastructure/session-store.js';
import {
  assertDemoOrigin,
  DEMO_SETTINGS,
  invalid,
  noStore,
  readDemoCookie,
  storageError,
  unauthorized,
  type DemoHttpSettings,
} from './http.js';

function requestedDisplayName(body: unknown): { profileId: string; displayName: string } {
  if (typeof body === 'object' && body !== null && !Array.isArray(body)) {
    const { profileId, displayName } = body as { profileId?: unknown; displayName?: unknown };
    if (typeof profileId === 'string' && profileId && typeof displayName === 'string') {
      return { profileId, displayName };
    }
  }
  throw invalid('Enter a display name from 1 to 80 characters.');
}

@Controller()
export class WorkspaceController {
  constructor(
    private readonly service: WorkspaceService,
    private readonly sessions: DemoSessionStore,
    @Inject(DEMO_SETTINGS) private readonly settings: DemoHttpSettings,
  ) {}

  @Get(workspacePath)
  async read(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<WorkspaceResponse> {
    noStore(response);
    const session = this.sessions.read(readDemoCookie(request));
    if (!session) throw unauthorized();
    try {
      return await this.service.read(session.accountId, session.workspace);
    } catch (error) {
      throw storageError(error);
    }
  }

  @Patch(workspaceProfilePath)
  async updateProfile(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DemoProfile> {
    noStore(response);
    assertDemoOrigin(request, this.settings.publicOrigin);
    const session = this.sessions.read(readDemoCookie(request));
    if (!session) throw unauthorized();
    const { profileId, displayName } = requestedDisplayName(body);
    try {
      return await this.service.updateProfile(session.accountId, profileId, displayName);
    } catch (error) {
      if (error instanceof WorkspaceConflictError) {
        throw new HttpException(
          {
            code: 'CONFLICT',
            message: 'This workspace changed in another tab. Reload it before saving.',
          },
          HttpStatus.CONFLICT,
        );
      }
      throw storageError(error, 'Enter a display name from 1 to 80 characters.');
    }
  }
}
