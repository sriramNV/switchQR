import { startServer } from '../apps/api/dist/demo/bootstrap.js';
import { readDemoConfig } from '../apps/api/dist/demo/config/demo.js';

process.env.PUBLIC_DIR ??= 'apps/web/out';
await startServer(() => readDemoConfig(process.env), '127.0.0.1');
