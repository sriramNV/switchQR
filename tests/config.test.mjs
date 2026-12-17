import assert from 'node:assert/strict';
import test from 'node:test';
import { readDemoConfig } from '../apps/api/src/config/demo.ts';
import { readHostedConfig } from '../apps/api/src/config/hosted.ts';

test('AC-4 demo defaults need no external configuration', () => {
  assert.deepEqual(readDemoConfig({}), { port: 3000, publicOrigin: 'http://localhost:3000' });
  assert.deepEqual(
    readDemoConfig({ PORT: '4000', PUBLIC_ORIGIN: 'http://example.test:4000/' }),
    { port: 4000, publicOrigin: 'http://example.test:4000' },
  );
});

test('AC-4 demo errors name the setting without including its value', () => {
  for (const PORT of ['', '0', '65536', ' 443', '2e3', 'private-port-marker']) {
    assert.throws(() => readDemoConfig({ PORT }), { message: 'Invalid configuration: PORT' });
  }
  for (const PUBLIC_ORIGIN of [
    'example.test',
    'https://name:secret@example.test',
    'https://example.test/private',
    'https://example.test/?',
    'https://example.test/#',
    'ftp://example.test',
  ]) {
    assert.throws(
      () => readDemoConfig({ PUBLIC_ORIGIN }),
      { message: 'Invalid configuration: PUBLIC_ORIGIN' },
    );
  }
});

test('AC-4 demo accepts the port bounds and normalizes an IPv6 origin', () => {
  for (const port of [1, 65535]) {
    assert.deepEqual(readDemoConfig({
      PORT: String(port),
      APP_MODE: 'demo',
      BILLING_ENABLED: 'false',
      PUBLIC_ORIGIN: 'http://[::1]:80/',
    }), { port, publicOrigin: 'http://[::1]' });
  }
  assert.throws(() => readDemoConfig({ APP_MODE: 'hosted' }), {
    message: 'Invalid configuration: APP_MODE',
  });
});

test('hosted startup requires its own settings and keeps billing disabled', () => {
  const hosted = {
    APP_MODE: 'hosted',
    PUBLIC_ORIGIN: 'https://qr.example.test',
    SUPABASE_URL: 'https://database.example.test',
    DATABASE_URL: 'postgresql://database.example.test/switchqr',
    SUPABASE_STORAGE_BUCKET: 'logos',
  };
  assert.deepEqual(readHostedConfig(hosted), { port: 3000, publicOrigin: hosted.PUBLIC_ORIGIN });
  const invalid = {
    APP_MODE: 'demo',
    PUBLIC_ORIGIN: 'http://qr.example.test',
    SUPABASE_URL: undefined,
    DATABASE_URL: 'file:///private-database',
    SUPABASE_STORAGE_BUCKET: '',
    BILLING_ENABLED: 'true',
  };
  for (const [setting, value] of Object.entries(invalid)) {
    assert.throws(
      () => readHostedConfig({ ...hosted, [setting]: value }),
      { message: `Invalid configuration: ${setting}` },
    );
  }
});

test('hosted configuration requires HTTPS for Supabase and accepts PostgreSQL URLs', () => {
  const settings = {
    PUBLIC_ORIGIN: 'https://qr.example.test',
    SUPABASE_URL: 'https://supabase.example.test',
    SUPABASE_STORAGE_BUCKET: 'logos',
    BILLING_ENABLED: 'false',
  };
  for (const protocol of ['postgres', 'postgresql']) {
    assert.equal(readHostedConfig({
      ...settings,
      DATABASE_URL: `${protocol}://database.example.test/switchqr`,
    }).publicOrigin, settings.PUBLIC_ORIGIN);
  }
  assert.throws(() => readHostedConfig({
    ...settings,
    SUPABASE_URL: 'http://supabase.example.test',
  }), { message: 'Invalid configuration: SUPABASE_URL' });
});
