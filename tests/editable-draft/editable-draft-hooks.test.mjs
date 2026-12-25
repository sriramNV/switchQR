import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';
import ts from 'typescript';

// Web sources use extensionless relative imports and TSX components.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) {
      const base = new URL(specifier, context.parentURL);
      for (const extension of ['.ts', '.tsx']) {
        const candidate = new URL(base.href + extension);
        if (existsSync(fileURLToPath(candidate))) {
          return { url: candidate.href, shortCircuit: true };
        }
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith('.tsx')) {
      const compiled = ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), {
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSX,
        },
      });
      return { format: 'module', shortCircuit: true, source: compiled.outputText };
    }
    return nextLoad(url, context);
  },
});

const requireApp = createRequire(new URL('../../apps/web/package.json', import.meta.url));
const React = requireApp('react');
const { createRoot } = requireApp('react-dom/client');

const { EDITABLE_DRAFT_LIFETIME_MS, EDITABLE_DRAFT_STORAGE_KEY } =
  await import('../../apps/web/lib/editable-draft.ts');
const { checkDemoAvailability } = await import('../../apps/web/lib/demo-availability.ts');
const { DRAFT_RETURN_CLEANUP_FAILED } =
  await import('../../apps/web/components/editable-draft-flow.ts');
const { useDraftReview } = await import('../../apps/web/components/use-draft-review.ts');
const { useEditableDraft } = await import('../../apps/web/components/use-editable-draft.tsx');
const { DemoEntryView } = await import('../../apps/web/components/demo-entry-view.tsx');

const DESTINATION = 'https://example.com/menu?lang=中文&x=1#top';
const NOW = Date.parse('2026-12-22T10:00:00.000Z');
const PROFILE = {
  id: 'profile-1',
  email: 'demo@example.com',
  displayName: 'Demo',
  createdAt: 0,
};

function createStorage() {
  const entries = new Map();
  const denied = { read: false, write: false, remove: false };
  return {
    entries,
    denied,
    getItem(key) {
      if (denied.read) throw new Error('Storage access denied');
      return entries.has(key) ? entries.get(key) : null;
    },
    setItem(key, value) {
      if (denied.write) throw new Error('Storage access denied');
      entries.set(key, String(value));
    },
    removeItem(key) {
      if (denied.remove) throw new Error('Storage access denied');
      entries.delete(key);
    },
  };
}

function draftRecord(fields = {}) {
  return { destination: DESTINATION, startedAt: NOW - 1000, stage: 'signup', ...fields };
}

function seedDraft(storage, record) {
  storage.setItem(EDITABLE_DRAFT_STORAGE_KEY, JSON.stringify(record));
}

function workspace(kind = 'personal') {
  return { profile: PROFILE, workspace: kind, plan: 'free', usage: 0, limit: 5, codes: [] };
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function mockFetch(handler) {
  const requests = [];
  globalThis.fetch = async (path, init = {}) => {
    const request = { path: String(path), method: init.method ?? 'GET' };
    requests.push(request);
    return handler(request, requests);
  };
  return requests;
}

function eventCounters() {
  return {
    clearPreview: 0,
    invalidateExport: 0,
    resetQrOptions: 0,
    cancelPendingExport: 0,
  };
}

describe('editable draft hooks', () => {
  const savedGlobals = {};
  const globalKeys = [
    'window',
    'document',
    'HTMLElement',
    'Node',
    'Event',
    'MouseEvent',
    'IS_REACT_ACT_ENVIRONMENT',
  ];
  let dom;
  let storage;
  let root;
  let container;
  let currentNow;
  let realDateNow;
  let originalFetch;

  beforeEach(() => {
    for (const key of globalKeys) {
      savedGlobals[key] = Object.getOwnPropertyDescriptor(globalThis, key);
    }
    realDateNow = Date.now;
    currentNow = NOW;
    Date.now = () => currentNow;
    originalFetch = globalThis.fetch;
    storage = createStorage();
    dom = new JSDOM('<!doctype html><html><body></body></html>', {
      url: 'http://localhost:3000/login/',
      virtualConsole: new VirtualConsole(),
    });
    Object.defineProperty(dom.window, 'sessionStorage', {
      value: storage,
      configurable: true,
    });
    globalThis.window = dom.window;
    globalThis.document = dom.window.document;
    globalThis.HTMLElement = dom.window.HTMLElement;
    globalThis.Node = dom.window.Node;
    globalThis.Event = dom.window.Event;
    globalThis.MouseEvent = dom.window.MouseEvent;
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterEach(async () => {
    if (root) {
      await React.act(async () => root.unmount());
      root = undefined;
    }
    container?.remove();
    dom.window.close();
    globalThis.fetch = originalFetch;
    Date.now = realDateNow;
    for (const key of globalKeys) {
      const descriptor = savedGlobals[key];
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });

  async function settle() {
    for (let index = 0; index < 4; index += 1) {
      await React.act(async () => {
        await new Promise(resolve => setImmediate(resolve));
      });
    }
  }

  async function render(element) {
    container = dom.window.document.createElement('div');
    dom.window.document.body.append(container);
    root = createRoot(container);
    await React.act(async () => {
      root.render(element);
    });
    await settle();
    return container;
  }

  async function unmount() {
    if (!root) return;
    await React.act(async () => {
      root.unmount();
    });
    root = undefined;
    container?.remove();
    container = undefined;
  }

  describe('useDraftReview', () => {
    let review;

    function DraftReviewHost({ initialFlow, events }) {
      const [flow, setFlowState] = React.useState(initialFlow);
      const draftFlowRef = React.useRef(initialFlow);
      const draftOp = React.useRef(0);
      const addressRef = React.useRef(DESTINATION);
      const focusReviewRef = React.useRef(false);
      const formRef = React.useRef(null);
      const [address, setAddressState] = React.useState(DESTINATION);
      const [, setEntryErrorState] = React.useState(null);
      addressRef.current = address;
      const setFlow = next => {
        draftFlowRef.current = next;
        setFlowState(next);
      };
      const setAddress = next => {
        addressRef.current = next;
        setAddressState(next);
      };
      const setEntryError = next => setEntryErrorState(next);
      const api = useDraftReview({
        draftFlowRef,
        draftOp,
        addressRef,
        focusReviewRef,
        formRef,
        setFlow,
        setAddress,
        setEntryError,
        clearPreview: () => {
          events.clearPreview += 1;
        },
        invalidateExport: () => {
          events.invalidateExport += 1;
        },
      });
      review = { flow, address, api };
      return null;
    }

    test('drops review when the session switches workspace', async () => {
      const draft = draftRecord({ stage: 'returning' });
      seedDraft(storage, draft);
      const events = eventCounters();
      mockFetch(() => jsonResponse(workspace('sample')));
      await render(
        React.createElement(DraftReviewHost, {
          initialFlow: { status: 'review', draft },
          events,
        }),
      );
      await React.act(async () => {
        await review.api.recheckReviewSession();
      });
      await settle();
      assert.equal(review.flow.status, 'notice');
      assert.equal(review.flow.tone, 'warning');
      assert.equal(review.flow.title, 'Demo session changed');
      assert.equal(review.address, '');
      assert.equal(storage.entries.has(EDITABLE_DRAFT_STORAGE_KEY), false);
      assert.equal(events.invalidateExport, 1);
      assert.equal(events.clearPreview, 1);
    });

    test('expires review that finishes after the draft deadline', async () => {
      const draft = draftRecord({
        stage: 'returning',
        startedAt: NOW - EDITABLE_DRAFT_LIFETIME_MS + 500,
      });
      seedDraft(storage, draft);
      const events = eventCounters();
      let releaseWorkspace;
      const pendingWorkspace = new Promise(resolve => {
        releaseWorkspace = resolve;
      });
      mockFetch(async () => {
        await pendingWorkspace;
        return jsonResponse(workspace('personal'));
      });
      await render(
        React.createElement(DraftReviewHost, {
          initialFlow: { status: 'review', draft },
          events,
        }),
      );
      let pendingConfirm;
      await React.act(async () => {
        pendingConfirm = review.api.confirmDestination();
        await Promise.resolve();
      });
      assert.equal(review.flow.status, 'review-checking');
      assert.equal(storage.entries.has(EDITABLE_DRAFT_STORAGE_KEY), true);
      currentNow = NOW + 500;
      await React.act(async () => {
        releaseWorkspace();
        await pendingConfirm;
      });
      await settle();
      assert.equal(review.flow.status, 'notice');
      assert.equal(review.flow.tone, 'error');
      assert.equal(review.flow.title, 'Editable draft expired');
      assert.equal(review.address, '');
      assert.equal(storage.entries.has(EDITABLE_DRAFT_STORAGE_KEY), false);
      assert.equal(events.invalidateExport, 1);
      assert.equal(events.clearPreview, 1);
    });

    test('confirms once and consumes the saved draft', async () => {
      const draft = draftRecord({ stage: 'returning' });
      seedDraft(storage, draft);
      let removals = 0;
      const removeItem = storage.removeItem.bind(storage);
      storage.removeItem = key => {
        removals += 1;
        return removeItem(key);
      };
      const events = eventCounters();
      const requests = mockFetch(() => jsonResponse(workspace('personal')));
      await render(
        React.createElement(DraftReviewHost, {
          initialFlow: { status: 'review', draft },
          events,
        }),
      );
      await React.act(async () => {
        await review.api.confirmDestination();
      });
      await settle();
      assert.equal(review.flow.status, 'confirmed');
      assert.equal(storage.entries.has(EDITABLE_DRAFT_STORAGE_KEY), false);
      assert.equal(removals, 1);
      assert.equal(requests.filter(request => request.path === '/api/workspace').length, 2);
      await React.act(async () => {
        await review.api.confirmDestination();
      });
      await settle();
      assert.equal(review.flow.status, 'confirmed');
      assert.equal(removals, 1);
      assert.equal(requests.length, 2);
    });
  });

  describe('useEditableDraft', () => {
    let editable;

    function EditableHost({ events }) {
      const [address, setAddress] = React.useState('');
      const [mode, setMode] = React.useState('static');
      const formRef = React.useRef(null);
      const controller = useEditableDraft({
        address,
        mode,
        formRef,
        setAddress,
        setMode,
        resetQrOptions: () => {
          events.resetQrOptions += 1;
        },
        clearPreview: () => {
          events.clearPreview += 1;
        },
        invalidateExport: () => {
          events.invalidateExport += 1;
        },
        cancelPendingExport: () => {
          events.cancelPendingExport += 1;
        },
      });
      editable = { address, mode, controller };
      return null;
    }

    test('restores a returning draft once, then starts fresh after reload', async () => {
      seedDraft(storage, draftRecord({ stage: 'returning' }));
      const events = eventCounters();
      const requests = mockFetch(({ path }) => {
        if (path === '/api/demo/session') return new Response(null, { status: 204 });
        return jsonResponse(workspace('personal'));
      });
      await render(React.createElement(EditableHost, { events }));
      assert.equal(editable.controller.draftPanel.props.flow.status, 'review');
      assert.equal(editable.address, DESTINATION);
      assert.equal(editable.mode, 'editable');
      assert.equal(storage.entries.has(EDITABLE_DRAFT_STORAGE_KEY), false);
      assert.equal(editable.controller.addressHidden, false);
      assert.ok(requests.filter(request => request.path === '/api/workspace').length >= 2);
      await unmount();
      const reloadRequests = mockFetch(() => new Response(null, { status: 204 }));
      await render(React.createElement(EditableHost, { events }));
      assert.equal(editable.controller.draftPanel.props.flow.status, 'idle');
      assert.equal(editable.address, '');
      assert.equal(reloadRequests.filter(request => request.path === '/api/workspace').length, 0);
    });

    test('keeps the returning draft when cleanup fails and retries after storage recovers', async () => {
      seedDraft(storage, draftRecord({ stage: 'returning' }));
      storage.denied.remove = true;
      const events = eventCounters();
      const requests = mockFetch(({ path }) => {
        if (path === '/api/demo/session') return new Response(null, { status: 204 });
        return jsonResponse(workspace('personal'));
      });
      await render(React.createElement(EditableHost, { events }));
      const failed = editable.controller.draftPanel.props.flow;
      assert.equal(failed.status, 'storage-error');
      assert.equal(failed.message, DRAFT_RETURN_CLEANUP_FAILED);
      assert.equal(failed.retry, 'cleanup-return');
      assert.equal(storage.entries.has(EDITABLE_DRAFT_STORAGE_KEY), true);
      assert.equal(editable.address, '');
      storage.denied.remove = false;
      await React.act(async () => {
        editable.controller.draftPanel.props.onRetryStorage();
      });
      await settle();
      assert.equal(editable.controller.draftPanel.props.flow.status, 'review');
      assert.equal(editable.address, DESTINATION);
      assert.equal(storage.entries.has(EDITABLE_DRAFT_STORAGE_KEY), false);
      assert.equal(requests.filter(request => request.path === '/api/workspace').length, 4);
    });

    test('typing cancels a failed return draft and keeps the new input', async () => {
      seedDraft(storage, draftRecord({ stage: 'returning' }));
      const events = eventCounters();
      let failWorkspace = true;
      mockFetch(({ path }) => {
        if (path === '/api/demo/session') return new Response(null, { status: 204 });
        if (failWorkspace) return jsonResponse({ code: 'UNAVAILABLE' }, 503);
        return jsonResponse(workspace('personal'));
      });
      await render(React.createElement(EditableHost, { events }));
      assert.equal(editable.controller.draftPanel.props.flow.status, 'temp-error');
      assert.equal(storage.entries.has(EDITABLE_DRAFT_STORAGE_KEY), true);
      const typed = 'https://example.org/fresh';
      await React.act(async () => {
        editable.controller.onAddressChange(typed);
      });
      await settle();
      assert.equal(editable.controller.draftPanel.props.flow.status, 'idle');
      assert.equal(editable.address, typed);
      assert.equal(storage.entries.has(EDITABLE_DRAFT_STORAGE_KEY), false);
      failWorkspace = false;
      await React.act(async () => {
        editable.controller.draftPanel.props.onRetryStorage();
      });
      await settle();
      assert.equal(editable.address, typed);
      assert.equal(editable.controller.draftPanel.props.flow.status, 'idle');
    });
  });

  describe('DemoEntryView marker recovery', () => {
    test('rechecks the marker on focus after it was unavailable', async () => {
      seedDraft(storage, draftRecord({ stage: 'login' }));
      mockFetch(() => new Response(null, { status: 404 }));
      assert.equal(await checkDemoAvailability(true), 'unavailable');
      const view = await render(React.createElement(DemoEntryView, { mode: 'login' }));
      assert.match(view.textContent, /Demo entry is not available/);
      assert.doesNotMatch(view.textContent, /Enter demo workspace/);
      mockFetch(() => new Response(null, { status: 204 }));
      await React.act(async () => {
        dom.window.dispatchEvent(new dom.window.Event('focus'));
      });
      await settle();
      assert.match(view.textContent, /Enter demo workspace/);
      assert.doesNotMatch(view.textContent, /Demo entry is not available/);
    });

    test('retries a failed marker check on pageshow', async () => {
      seedDraft(storage, draftRecord({ stage: 'signup' }));
      mockFetch(() => new Response(null, { status: 500 }));
      assert.equal(await checkDemoAvailability(true), 'error');
      const view = await render(React.createElement(DemoEntryView, { mode: 'signup' }));
      assert.match(view.textContent, /Could not check demo access/);
      mockFetch(() => new Response(null, { status: 204 }));
      await React.act(async () => {
        dom.window.dispatchEvent(new dom.window.Event('pageshow'));
      });
      await settle();
      assert.match(view.textContent, /Enter demo workspace/);
      assert.doesNotMatch(view.textContent, /Could not check demo access/);
    });

    test('restores focus after retrying a marker failure', async () => {
      seedDraft(storage, draftRecord({ stage: 'login' }));
      mockFetch(() => new Response(null, { status: 500 }));
      assert.equal(await checkDemoAvailability(true), 'error');
      const view = await render(React.createElement(DemoEntryView, { mode: 'login' }));
      const retry = Array.from(view.querySelectorAll('button')).find(button =>
        button.textContent?.includes('Try again'),
      );
      assert.ok(retry);
      mockFetch(() => new Response(null, { status: 204 }));
      await React.act(async () => {
        retry.click();
      });
      await settle();
      assert.match(view.textContent, /Enter demo workspace/);
      assert.equal(dom.window.document.activeElement?.textContent?.trim(), 'Enter demo workspace');
    });

    test('restores focus after draft storage recovers', async () => {
      seedDraft(storage, draftRecord({ stage: 'login' }));
      storage.denied.read = true;
      mockFetch(() => new Response(null, { status: 204 }));
      assert.equal(await checkDemoAvailability(true), 'available');
      const view = await render(React.createElement(DemoEntryView, { mode: 'login' }));
      assert.match(view.textContent, /Draft storage is unavailable/);
      const retry = Array.from(view.querySelectorAll('button')).find(button =>
        button.textContent?.includes('Try again'),
      );
      assert.ok(retry);
      storage.denied.read = false;
      await React.act(async () => {
        retry.click();
      });
      await settle();
      assert.match(view.textContent, /Enter demo workspace/);
      assert.equal(dom.window.document.activeElement?.textContent?.trim(), 'Enter demo workspace');
    });
  });
});
