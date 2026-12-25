import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { afterEach, beforeEach, describe, test } from 'node:test';

// Web sources use extensionless relative imports; Node type stripping needs the extension.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});

const {
  EDITABLE_DRAFT_LIFETIME_MS,
  EDITABLE_DRAFT_STORAGE_KEY,
  draftDeadline,
  readDraft,
  removeDraft,
  writeDraft,
} = await import('../../apps/web/lib/editable-draft.ts');
const { checkDemoAvailability } = await import('../../apps/web/lib/demo-availability.ts');
const {
  DemoApiError,
  enterWorkspace,
  isDemoProfile,
  isDemoSessionResponse,
  isWorkspaceResponse,
  loadWorkspace,
} = await import('../../apps/web/lib/demo-api.ts');
const { loadCurrentWorkspace } = await import('../../apps/web/components/editable-draft-flow.ts');

const DESTINATION = 'https://example.com/menu?lang=中文&x=1#top';
const NOW = Date.parse('2026-12-22T10:00:00.000Z');

function createStorage() {
  const entries = new Map();
  const denied = { read: false, write: false, remove: false };
  const writes = [];
  return {
    entries,
    denied,
    writes,
    getItem(key) {
      if (denied.read) throw new Error('Storage access denied');
      return entries.has(key) ? entries.get(key) : null;
    },
    setItem(key, value) {
      if (denied.write) throw new Error('Storage access denied');
      writes.push([key, String(value)]);
      entries.set(key, String(value));
    },
    removeItem(key) {
      if (denied.remove) throw new Error('Storage access denied');
      entries.delete(key);
    },
  };
}

describe('editable draft record', () => {
  let storage;

  beforeEach(() => {
    storage = createStorage();
    globalThis.window = { sessionStorage: storage };
  });

  afterEach(() => {
    delete globalThis.window;
  });

  function record(fields = {}) {
    return { destination: DESTINATION, startedAt: NOW - 1000, stage: 'signup', ...fields };
  }

  function store(value) {
    storage.setItem(
      EDITABLE_DRAFT_STORAGE_KEY,
      typeof value === 'string' ? value : JSON.stringify(value),
    );
  }

  test('writes and reads back exactly the three documented fields', () => {
    const draft = record();
    assert.equal(writeDraft(draft), true);
    assert.deepEqual(readDraft(NOW), { status: 'valid', draft });
    const stored = JSON.parse(storage.entries.get(EDITABLE_DRAFT_STORAGE_KEY));
    assert.deepEqual(Object.keys(stored).sort(), ['destination', 'stage', 'startedAt']);
  });

  test('reports missing when no record is stored', () => {
    assert.deepEqual(readDraft(NOW), { status: 'missing' });
  });

  test('reports unavailable outside a browser window', () => {
    const savedWindow = globalThis.window;
    delete globalThis.window;
    try {
      assert.deepEqual(readDraft(NOW), { status: 'unavailable' });
      assert.equal(writeDraft(record()), false);
      assert.equal(removeDraft(), false);
    } finally {
      globalThis.window = savedWindow;
    }
  });

  for (const [label, raw] of [
    ['unparseable JSON', '{not json'],
    ['an array', '[]'],
    ['null', 'null'],
    ['a string', '"https://example.com"'],
    ['an extra field', JSON.stringify({ ...record(), owner: 'someone' })],
    ['a missing field', JSON.stringify({ destination: DESTINATION, stage: 'signup' })],
    ['a non string destination', JSON.stringify(record({ destination: 42 }))],
    ['a non numeric timestamp', JSON.stringify(record({ startedAt: String(NOW) }))],
    ['an unknown stage', JSON.stringify(record({ stage: 'returning2' }))],
    ['a fractional timestamp', JSON.stringify(record({ startedAt: NOW - 0.5 }))],
    ['a negative timestamp', JSON.stringify(record({ startedAt: -1 }))],
    ['a future timestamp', JSON.stringify(record({ startedAt: NOW + 1 }))],
  ]) {
    test(`rejects ${label}`, () => {
      store(raw);
      assert.deepEqual(readDraft(NOW), { status: 'invalid', reason: 'invalid' });
    });
  }

  test('rejects addresses that do not survive validation unchanged', () => {
    for (const destination of [
      `  ${DESTINATION}  `,
      'https://user:pass@example.com/menu',
      'example.com/menu',
      'ftp://example.com/menu',
    ]) {
      store(record({ destination }));
      assert.deepEqual(readDraft(NOW), { status: 'invalid', reason: 'invalid' }, destination);
    }
  });

  test('accepts the last millisecond and rejects the deadline', () => {
    store(record({ startedAt: NOW - EDITABLE_DRAFT_LIFETIME_MS + 1 }));
    assert.equal(readDraft(NOW).status, 'valid');
    store(record({ startedAt: NOW - EDITABLE_DRAFT_LIFETIME_MS }));
    assert.deepEqual(readDraft(NOW), { status: 'invalid', reason: 'expired' });
  });

  test('reading never extends the lifetime', () => {
    store(record({ startedAt: NOW - 500_000 }));
    const writesAfterStore = storage.writes.length;
    assert.equal(readDraft(NOW).status, 'valid');
    assert.equal(storage.writes.length, writesAfterStore);
    assert.deepEqual(readDraft(NOW + 400_000), { status: 'invalid', reason: 'expired' });
  });

  test('reports unavailable and refuses writes when storage is denied', () => {
    storage.denied.read = true;
    assert.deepEqual(readDraft(NOW), { status: 'unavailable' });
    storage.denied.write = true;
    assert.equal(writeDraft(record()), false);
    storage.denied.remove = true;
    assert.equal(removeDraft(), false);
  });

  test('removes only the versioned draft key', () => {
    storage.setItem('other-key', 'keep');
    store(record());
    assert.equal(removeDraft(), true);
    assert.equal(storage.entries.has(EDITABLE_DRAFT_STORAGE_KEY), false);
    assert.equal(storage.entries.get('other-key'), 'keep');
  });

  test('the deadline is the start plus the configured lifetime', () => {
    assert.equal(draftDeadline(record()), NOW - 1000 + EDITABLE_DRAFT_LIFETIME_MS);
  });
});

describe('demo availability marker', () => {
  let originalFetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  test('requests the marker with same origin credentials and no caching', async () => {
    const requests = [];
    globalThis.fetch = async (path, init) => {
      requests.push({ path, init });
      return new Response(null, { status: 204 });
    };
    assert.equal(await checkDemoAvailability(true), 'available');
    assert.equal(requests.length, 1);
    assert.equal(requests[0].path, '/api/demo/session');
    assert.equal(requests[0].init.method, 'GET');
    assert.equal(requests[0].init.credentials, 'same-origin');
    assert.equal(requests[0].init.cache, 'no-store');
    assert.ok(requests[0].init.signal instanceof AbortSignal);
  });

  for (const status of [500, 502, 408, 429]) {
    test(`maps status ${status} to error`, async () => {
      globalThis.fetch = async () => new Response(null, { status });
      assert.equal(await checkDemoAvailability(true), 'error');
    });
  }

  for (const status of [404, 401, 403]) {
    test(`maps status ${status} to unavailable`, async () => {
      globalThis.fetch = async () => new Response(null, { status });
      assert.equal(await checkDemoAvailability(true), 'unavailable');
    });
  }

  test('maps a network failure to error', async () => {
    globalThis.fetch = async () => {
      throw new TypeError('fetch failed');
    };
    assert.equal(await checkDemoAvailability(true), 'error');
  });

  test('maps an aborted marker request to error', async () => {
    globalThis.fetch = async () => {
      throw new DOMException('The operation timed out', 'TimeoutError');
    };
    assert.equal(await checkDemoAvailability(true), 'error');
  });

  test('reuses the cached result until a forced check', async () => {
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return new Response(null, { status: 204 });
    };
    await checkDemoAvailability(true);
    await checkDemoAvailability();
    assert.equal(calls, 1);
    await checkDemoAvailability(true);
    assert.equal(calls, 2);
  });

  test('retries after a transient failure instead of caching it', async () => {
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return new Response(null, { status: calls === 1 ? 500 : 204 });
    };
    assert.equal(await checkDemoAvailability(true), 'error');
    assert.equal(await checkDemoAvailability(), 'available');
    assert.equal(calls, 2);
  });

  test('cancels the response body instead of leaving it open', async () => {
    let cancelled = 0;
    globalThis.fetch = async () => {
      const body = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('ignored'));
        },
        cancel() {
          cancelled += 1;
        },
      });
      return new Response(body, { status: 500 });
    };
    assert.equal(await checkDemoAvailability(true), 'error');
    assert.equal(cancelled, 1);
  });
});

describe('workspace response validation', () => {
  const profile = { id: 'profile-1', email: 'demo@example.com', displayName: 'Demo', createdAt: 0 };
  const response = {
    profile,
    workspace: 'personal',
    plan: 'free',
    usage: 0,
    limit: 5,
    codes: [],
  };

  test('accepts finite non negative plan counts', () => {
    assert.equal(isWorkspaceResponse(response), true);
    assert.equal(isWorkspaceResponse({ ...response, usage: 4, limit: 5 }), true);
    assert.equal(isWorkspaceResponse({ ...response, usage: 0, limit: 0 }), true);
  });

  for (const value of [Number.NaN, Number.POSITIVE_INFINITY, -1]) {
    test(`rejects ${value} as a plan count`, () => {
      assert.equal(isWorkspaceResponse({ ...response, usage: value }), false);
      assert.equal(isWorkspaceResponse({ ...response, limit: value }), false);
    });
  }
});

describe('demo API client', () => {
  const profile = { id: 'profile-1', email: 'demo@example.com', displayName: 'Demo', createdAt: 0 };
  const workspace = {
    profile,
    workspace: 'personal',
    plan: 'free',
    usage: 0,
    limit: 5,
    codes: [],
  };
  let originalFetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  test('enters the personal workspace with one explicit JSON request', async () => {
    const requests = [];
    globalThis.fetch = async (path, init) => {
      requests.push({ path, init });
      return new Response(JSON.stringify({ workspace: 'personal', profile }), { status: 200 });
    };
    assert.deepEqual(await enterWorkspace('personal'), { workspace: 'personal', profile });
    assert.equal(requests.length, 1);
    assert.equal(requests[0].path, '/api/demo/session');
    assert.equal(requests[0].init.method, 'POST');
    assert.equal(requests[0].init.credentials, 'same-origin');
    assert.equal(requests[0].init.cache, 'no-store');
    assert.ok(requests[0].init.signal instanceof AbortSignal);
    assert.deepEqual(JSON.parse(requests[0].init.body), { workspace: 'personal' });
  });

  test('rejects an entry response without a workspace profile', async () => {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ workspace: 'personal' }), { status: 200 });
    await assert.rejects(
      enterWorkspace('personal'),
      error =>
        error instanceof DemoApiError && error.status === 200 && error.code === 'INVALID_RESPONSE',
    );
  });

  test('loads the workspace and maps a server refusal to a typed error', async () => {
    globalThis.fetch = async () => new Response(JSON.stringify(workspace), { status: 200 });
    assert.deepEqual(await loadWorkspace(), workspace);

    globalThis.fetch = async () =>
      new Response(JSON.stringify({ code: 'UNAUTHENTICATED', message: 'Demo session needed.' }), {
        status: 401,
      });
    await assert.rejects(
      loadWorkspace(),
      error =>
        error instanceof DemoApiError &&
        error.status === 401 &&
        error.code === 'UNAUTHENTICATED' &&
        error.message === 'Demo session needed.',
    );
  });

  test('requires a second agreeing read before accepting a personal workspace', async () => {
    const sample = { ...workspace, workspace: 'sample' };
    const responses = [workspace, sample];
    let calls = 0;
    globalThis.fetch = async () =>
      new Response(JSON.stringify(responses[calls++]), { status: 200 });
    assert.deepEqual(await loadCurrentWorkspace(), sample);
    assert.equal(calls, 2);
  });

  test('does not re-read a workspace response that is already sample', async () => {
    const sample = { ...workspace, workspace: 'sample' };
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return new Response(JSON.stringify(sample), { status: 200 });
    };
    assert.deepEqual(await loadCurrentWorkspace(), sample);
    assert.equal(calls, 1);
  });

  test('uses a stable fallback for an error without a JSON body', async () => {
    globalThis.fetch = async () => new Response('upstream failed', { status: 502 });
    await assert.rejects(
      loadWorkspace(),
      error =>
        error instanceof DemoApiError && error.status === 502 && error.code === 'REQUEST_FAILED',
    );
  });

  test('reports a network loss as a retryable demo error', async () => {
    globalThis.fetch = async () => {
      throw new TypeError('fetch failed');
    };
    await assert.rejects(
      loadWorkspace(),
      error =>
        error instanceof DemoApiError && error.status === 0 && error.code === 'NETWORK_ERROR',
    );
  });

  test('reports an aborted request as a retryable demo error', async () => {
    globalThis.fetch = async () => {
      throw new DOMException('The operation timed out', 'TimeoutError');
    };
    await assert.rejects(
      loadWorkspace(),
      error =>
        error instanceof DemoApiError && error.status === 0 && error.code === 'NETWORK_ERROR',
    );
  });

  test('reports a timeout while reading the response body as a retryable demo error', async () => {
    globalThis.fetch = async () => ({
      status: 200,
      ok: true,
      json: async () => {
        throw new DOMException('The operation timed out', 'TimeoutError');
      },
    });
    await assert.rejects(
      loadWorkspace(),
      error =>
        error instanceof DemoApiError && error.status === 0 && error.code === 'NETWORK_ERROR',
    );
  });

  test('rejects a successful response with no JSON body', async () => {
    globalThis.fetch = async () => new Response('null', { status: 200 });
    await assert.rejects(
      loadWorkspace(),
      error =>
        error instanceof DemoApiError && error.status === 200 && error.code === 'INVALID_RESPONSE',
    );
  });

  test('recognizes only complete profiles and session responses', () => {
    assert.equal(isDemoProfile(profile), true);
    assert.equal(isDemoProfile({ ...profile, createdAt: Number.NaN }), false);
    assert.equal(isDemoProfile({ ...profile, displayName: 7 }), false);
    assert.equal(isDemoSessionResponse({ workspace: 'sample', profile }), true);
    assert.equal(isDemoSessionResponse({ workspace: 'other', profile }), false);
    assert.equal(isDemoSessionResponse({ workspace: 'personal', profile: { id: 'x' } }), false);
  });
});
