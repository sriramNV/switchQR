import { readServerConfig, type Environment, type ServerConfig } from './server.ts';

export function readDemoConfig(environment: Environment): ServerConfig {
  return readServerConfig(environment, 'demo', 'http://localhost:3000');
}
