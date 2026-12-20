import { startServer } from '../bootstrap.js';
import { readDemoConfig } from '../config/demo.js';
import { createDemoSetup } from './demo.setup.js';

export function startDemo(
  environment: NodeJS.ProcessEnv = process.env,
  host = '0.0.0.0',
): Promise<void> {
  return startServer(
    () => readDemoConfig(environment),
    host,
    config => createDemoSetup(environment, config),
  );
}
