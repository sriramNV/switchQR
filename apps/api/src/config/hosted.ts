import {
  ConfigurationError,
  readOrigin,
  readServerConfig,
  type Environment,
  type ServerConfig,
} from './server.ts';

export function readHostedConfig(environment: Environment): ServerConfig {
  const config = readServerConfig(environment, 'hosted');
  readOrigin(environment.SUPABASE_URL, 'SUPABASE_URL', true);

  const databaseUrl = URL.parse(environment.DATABASE_URL ?? '');
  if (!databaseUrl?.hostname || !['postgres:', 'postgresql:'].includes(databaseUrl.protocol)) {
    throw new ConfigurationError('DATABASE_URL');
  }
  if (!environment.SUPABASE_STORAGE_BUCKET?.trim()) {
    throw new ConfigurationError('SUPABASE_STORAGE_BUCKET');
  }
  return config;
}
