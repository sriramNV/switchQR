import { startDemo } from '../apps/api/dist/demo/demo/start.js';

process.env.PUBLIC_DIR ??= 'apps/web/out';
process.env.DEMO_DATABASE_FILE ??= '.switchqr/demo.sqlite';
await startDemo(process.env, '127.0.0.1');
