import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { demoSessionPath, type DemoSessionResponse, type WorkspaceKind } from '@switchqr/shared';
import type { Request, Response } from 'express';
import { WorkspaceService } from '../application/workspace.service.js';
import { DemoSessionStore } from '../infrastructure/session-store.js';
import {
  assertDemoOrigin,
  clearDemoCookie,
  DEMO_SETTINGS,
  invalid,
  noStore,
  readDemoCookie,
  setDemoCookie,
  storageError,
  type DemoHttpSettings,
} from './http.js';

function requestedWorkspace(body: unknown): WorkspaceKind {
  if (typeof body === 'object' && body !== null && !Array.isArray(body)) {
    const record = body as Record<string, unknown>;
    const keys = Object.keys(record);
    if (
      keys.length === 1 &&
      keys[0] === 'workspace' &&
      (record.workspace === 'personal' || record.workspace === 'sample')
    ) {
      return record.workspace;
    }
  }
  throw invalid('Choose a workspace to enter.');
}

@Controller()
export class DemoSessionController {
  constructor(
    private readonly service: WorkspaceService,
    private readonly sessions: DemoSessionStore,
    @Inject(DEMO_SETTINGS) private readonly settings: DemoHttpSettings,
  ) {}

  // A no-op marker so the static site can hide demo entry on the hosted target.
  @Get(demoSessionPath)
  @HttpCode(HttpStatus.NO_CONTENT)
  status(@Res({ passthrough: true }) response: Response): void {
    noStore(response);
  }

  @Post(demoSessionPath)
  @HttpCode(HttpStatus.OK)
  async enter(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DemoSessionResponse> {
    noStore(response);
    assertDemoOrigin(request, this.settings.publicOrigin);
    const workspace = requestedWorkspace(body);
    try {
      const result = await this.service.enter(workspace);
      const token = this.sessions.rotate(readDemoCookie(request), result.profile.id, workspace);
      setDemoCookie(response, this.settings.publicOrigin, token);
      return result;
    } catch (error) {
      throw storageError(error);
    }
  }

  @Delete(demoSessionPath)
  @HttpCode(HttpStatus.NO_CONTENT)
  leave(@Req() request: Request, @Res({ passthrough: true }) response: Response): void {
    noStore(response);
    assertDemoOrigin(request, this.settings.publicOrigin);
    this.sessions.revoke(readDemoCookie(request));
    clearDemoCookie(response, this.settings.publicOrigin);
  }
}
