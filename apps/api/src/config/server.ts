export type Environment = Readonly<Record<string, string | undefined>>;
export type Mode = 'demo' | 'hosted';

export interface ServerConfig {
  mode: Mode;
  port: number;
  publicOrigin: string;
}

type Setting =
  | 'APP_MODE'
  | 'PORT'
  | 'PUBLIC_ORIGIN'
  | 'SUPABASE_URL'
  | 'DATABASE_URL'
  | 'SUPABASE_STORAGE_BUCKET'
  | 'BILLING_ENABLED';

export class ConfigurationError extends Error {
  constructor(setting: Setting) {
    super(`Invalid configuration: ${setting}`);
    this.name = 'ConfigurationError';
  }
}

export function readOrigin(
  value: string | undefined,
  setting: 'PUBLIC_ORIGIN' | 'SUPABASE_URL',
  httpsOnly: boolean,
): string {
  if (value === undefined || !/^https?:\/\/[^/?#\\\s]+\/?$/i.test(value)) {
    throw new ConfigurationError(setting);
  }
  const url = URL.parse(value);
  if (
    !url ||
    url.username ||
    url.password ||
    value.includes('@') ||
    (httpsOnly && url.protocol !== 'https:')
  ) {
    throw new ConfigurationError(setting);
  }
  return url.origin;
}

export function readServerConfig(
  environment: Environment,
  mode: Mode,
  defaultOrigin?: string,
): ServerConfig {
  if (environment.APP_MODE !== undefined && environment.APP_MODE !== mode) {
    throw new ConfigurationError('APP_MODE');
  }

  const portText = environment.PORT ?? '3000';
  const port = Number(portText);
  if (!/^\d+$/.test(portText) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ConfigurationError('PORT');
  }

  if (environment.BILLING_ENABLED !== undefined && environment.BILLING_ENABLED !== 'false') {
    throw new ConfigurationError('BILLING_ENABLED');
  }

  return {
    mode,
    port,
    publicOrigin: readOrigin(
      environment.PUBLIC_ORIGIN ?? defaultOrigin,
      'PUBLIC_ORIGIN',
      mode === 'hosted',
    ),
  };
}
