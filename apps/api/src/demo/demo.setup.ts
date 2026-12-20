import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { ServerSetup } from '../bootstrap.js';
import type { ServerConfig } from '../config/server.js';
import { DemoStore } from '../db/demo.js';
import { openSQLite } from '../db/infrastructure/sqlite.js';
import { WorkspaceService } from './application/workspace.service.js';
import { SqliteDemoFixtures } from './infrastructure/sample-fixtures.js';
import { DemoSessionStore } from './infrastructure/session-store.js';
import { DemoSessionController } from './presentation/demo-session.controller.js';
import { DEMO_SETTINGS } from './presentation/http.js';
import { WorkspaceController } from './presentation/workspace.controller.js';

export const DEMO_SHUTDOWN = Symbol('DEMO_SHUTDOWN');

export async function createDemoSetup(
  environment: NodeJS.ProcessEnv,
  config: ServerConfig,
): Promise<ServerSetup> {
  const file = environment.DEMO_DATABASE_FILE ?? '/app/data/switchqr.sqlite';
  if (!file.trim()) throw new Error('Missing demo database file');
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const database = openSQLite(file);
  try {
    const storage = new DemoStore(database, { publicOrigin: config.publicOrigin });
    const fixtures = new SqliteDemoFixtures(database);
    const service = new WorkspaceService(storage, fixtures);
    const sessions = new DemoSessionStore();
    let closed = false;
    const shutdown = async () => {
      if (closed) return;
      closed = true;
      await storage.close();
    };
    const hook = {
      async onApplicationShutdown() {
        await shutdown();
      },
    };
    return {
      controllers: [DemoSessionController, WorkspaceController],
      providers: [
        { provide: WorkspaceService, useValue: service },
        { provide: DemoSessionStore, useValue: sessions },
        { provide: DEMO_SETTINGS, useValue: { publicOrigin: config.publicOrigin } },
        { provide: DEMO_SHUTDOWN, useValue: hook },
      ],
      shutdown,
    };
  } catch (error) {
    await database.close().catch(() => undefined);
    throw error;
  }
}
