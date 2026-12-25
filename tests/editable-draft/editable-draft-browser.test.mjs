/* global document, getComputedStyle, HTMLElement, window */
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { chromium } from 'playwright';

const outputDirectory = resolve('apps/web/out');
const STORAGE_KEY = 'switchqr.editable.website.v1';
const DESTINATION = 'https://example.com/menu?lang=中文#top';
const REVIEW_HEADING = 'Use this destination for your editable QR?';
const CONFIRMED_HEADING = 'Destination confirmed. No QR code has been created.';
const PROFILE = {
  id: 'profile-1',
  email: 'demo@example.com',
  displayName: 'Demo',
  createdAt: 0,
};

const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

function startStaticServer() {
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    let pathname = decodeURIComponent(url.pathname);
    if (pathname.endsWith('/')) pathname += 'index.html';
    const file = resolve(outputDirectory, `.${pathname}`);
    if (
      !file.startsWith(`${outputDirectory}${sep}`) ||
      !existsSync(file) ||
      !statSync(file).isFile()
    ) {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }
    response.writeHead(200, {
      'content-type': contentTypes[extname(file)] ?? 'application/octet-stream',
    });
    response.end(readFileSync(file));
  });
  server.listen(0, '127.0.0.1');
  return server;
}

function workspaceBody(workspace) {
  return { profile: PROFILE, workspace, plan: 'free', usage: 0, limit: 5, codes: [] };
}

function sessionBody(workspace) {
  return { profile: PROFILE, workspace };
}

function createHold() {
  let markStarted;
  let markReleased;
  const started = new Promise(resolveStarted => {
    markStarted = resolveStarted;
  });
  const release = new Promise(resolveRelease => {
    markReleased = resolveRelease;
  });
  return { started, release, markStarted, markReleased };
}

async function jsonResponse(route, status, body) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

async function installApiMocks(page) {
  const state = {
    markerStatus: 204,
    workspaceState: 'personal',
    workspaceHold: null,
    workspaceRequests: 0,
  };
  await page.route('**/api/demo/session', async route => {
    const request = route.request();
    if (request.method() === 'GET') {
      if (state.markerStatus === 204) await route.fulfill({ status: 204 });
      else await jsonResponse(route, state.markerStatus, { code: 'UNAVAILABLE' });
      return;
    }
    if (request.method() === 'POST') {
      const body = request.postDataJSON();
      await jsonResponse(
        route,
        200,
        sessionBody(body?.workspace === 'sample' ? 'sample' : 'personal'),
      );
      return;
    }
    await route.fulfill({ status: 204 });
  });
  await page.route('**/api/workspace', async route => {
    state.workspaceRequests += 1;
    const body = workspaceBody(state.workspaceState);
    if (state.workspaceHold) {
      const hold = state.workspaceHold;
      state.workspaceHold = null;
      hold.markStarted();
      await hold.release;
    }
    await jsonResponse(route, 200, body);
  });
  return state;
}

describe('editable draft browser checks', () => {
  let server;
  let baseURL;
  let browser;

  before(async () => {
    execSync('pnpm run build:web', { stdio: 'inherit' });
    server = startStaticServer();
    await once(server, 'listening');
    baseURL = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({ executablePath: process.env.SWITCHQR_BROWSER_EXECUTABLE });
  });

  after(async () => {
    await browser?.close();
    await new Promise((resolveClose, reject) => {
      server.close(error => (error ? reject(error) : resolveClose()));
    });
  });

  async function openPage(t, options = {}) {
    const page = await browser.newPage({
      baseURL,
      viewport: { width: 1440, height: 1000 },
      ...options,
    });
    await page.bringToFront();
    t.after(() => page.close());
    return page;
  }

  function addressField(page) {
    return page.getByRole('textbox', { name: 'Website address' });
  }

  async function seedDraftInitScript(page, stage) {
    await page.addInitScript(
      ({ key, destination, stage }) => {
        sessionStorage.setItem(key, JSON.stringify({ destination, startedAt: Date.now(), stage }));
      },
      { key: STORAGE_KEY, destination: DESTINATION, stage },
    );
  }

  async function seedDraft(page, record) {
    await page.evaluate(
      ({ key, value }) => {
        sessionStorage.setItem(key, JSON.stringify(value));
      },
      { key: STORAGE_KEY, value: record },
    );
  }

  async function openReview(page, api, record = {}) {
    await page.goto('/');
    await seedDraft(page, {
      destination: DESTINATION,
      startedAt: await page.evaluate(() => Date.now()),
      stage: 'returning',
      ...record,
    });
    await page.goto('/');
    await page.getByRole('heading', { name: REVIEW_HEADING }).waitFor();
    assert.equal(api.workspaceState, 'personal');
  }

  test('AC-4 expiry fires at the deadline while the entry page is active', async t => {
    const now = Date.parse('2026-12-22T10:00:00.000Z');
    const page = await openPage(t);
    await page.clock.install({ time: now });
    await installApiMocks(page);
    await seedDraftInitScript(page, 'login');
    await page.goto('/login/');
    await page.getByRole('button', { name: 'Enter demo workspace' }).waitFor();
    assert.notEqual(await page.evaluate(key => sessionStorage.getItem(key), STORAGE_KEY), null);

    await page.clock.fastForward(900_000);
    await page.getByText('Editable draft expired').waitFor();
    assert.equal(await page.evaluate(key => sessionStorage.getItem(key), STORAGE_KEY), null);
    assert.equal(await addressField(page).count(), 0);
  });

  test('AC-4 expiry clears an active review at the original deadline', async t => {
    const now = Date.parse('2026-12-22T10:00:00.000Z');
    const page = await openPage(t);
    await page.clock.install({ time: now });
    const api = await installApiMocks(page);
    await page.goto('/');
    await seedDraft(page, { destination: DESTINATION, startedAt: now, stage: 'returning' });
    await page.goto('/');
    await page.getByRole('heading', { name: REVIEW_HEADING }).waitFor();
    assert.equal(api.workspaceState, 'personal');

    await page.clock.fastForward(900_000);
    await page.getByText('Editable draft expired').waitFor();
    assert.equal(await page.evaluate(key => sessionStorage.getItem(key), STORAGE_KEY), null);
    assert.equal(await addressField(page).inputValue(), '');
    assert.equal(await page.getByRole('heading', { name: REVIEW_HEADING }).count(), 0);
  });

  test('AC-4 discard and Back/Forward history do not revive the draft', async t => {
    const page = await openPage(t);
    const api = await installApiMocks(page);
    await openReview(page, api);
    await page.getByRole('button', { name: 'Discard draft' }).click();
    await page.getByRole('heading', { level: 1, name: 'Create your QR code' }).waitFor();
    assert.equal(await addressField(page).inputValue(), '');
    assert.equal(await page.evaluate(key => sessionStorage.getItem(key), STORAGE_KEY), null);

    await page.goto('/design-system/');
    await page.goBack();
    await page.waitForURL(url => url.pathname === '/');
    await page.getByRole('heading', { level: 1, name: 'Create your QR code' }).waitFor();
    assert.equal(await addressField(page).inputValue(), '');
    assert.equal(await page.getByRole('heading', { name: REVIEW_HEADING }).count(), 0);
    assert.equal(await page.getByRole('heading', { name: CONFIRMED_HEADING }).count(), 0);
    assert.equal(await page.evaluate(key => sessionStorage.getItem(key), STORAGE_KEY), null);

    await page.goForward();
    await page.waitForURL(url => url.pathname === '/design-system/');
    await page.goBack();
    await page.waitForURL(url => url.pathname === '/');
    await page.getByRole('heading', { level: 1, name: 'Create your QR code' }).waitFor();
    assert.equal(await addressField(page).inputValue(), '');
    assert.equal(await page.evaluate(key => sessionStorage.getItem(key), STORAGE_KEY), null);
  });

  test('AC-4 confirmed review does not return through Back/Forward history', async t => {
    const page = await openPage(t);
    const api = await installApiMocks(page);
    await openReview(page, api);
    await page.getByRole('button', { name: 'Confirm destination' }).click();
    await page.getByRole('heading', { name: CONFIRMED_HEADING }).waitFor();
    assert.equal(await page.evaluate(key => sessionStorage.getItem(key), STORAGE_KEY), null);

    await page.goto('/design-system/');
    await page.goBack();
    await page.waitForURL(url => url.pathname === '/');
    await page.getByRole('heading', { level: 1, name: 'Create your QR code' }).waitFor();
    assert.equal(await addressField(page).inputValue(), '');
    assert.equal(await page.getByRole('heading', { name: CONFIRMED_HEADING }).count(), 0);
    assert.equal(await page.getByRole('heading', { name: REVIEW_HEADING }).count(), 0);
    assert.equal(await page.evaluate(key => sessionStorage.getItem(key), STORAGE_KEY), null);

    await page.goForward();
    await page.waitForURL(url => url.pathname === '/design-system/');
    await page.goBack();
    await page.waitForURL(url => url.pathname === '/');
    await page.getByRole('heading', { level: 1, name: 'Create your QR code' }).waitFor();
    assert.equal(await addressField(page).inputValue(), '');
    assert.equal(await page.evaluate(key => sessionStorage.getItem(key), STORAGE_KEY), null);
  });

  test('AC-5 held personal return read clears draft after a workspace switch', async t => {
    const page = await openPage(t);
    const api = await installApiMocks(page);
    const hold = createHold();
    api.workspaceHold = hold;
    await page.goto('/');
    await seedDraft(page, {
      destination: DESTINATION,
      startedAt: await page.evaluate(() => Date.now()),
      stage: 'returning',
    });
    await page.goto('/');
    await hold.started;
    api.workspaceState = 'sample';
    hold.markReleased();

    await page.getByText('Draft not restored').waitFor();
    assert.equal(await page.evaluate(key => sessionStorage.getItem(key), STORAGE_KEY), null);
    assert.equal(await page.getByRole('heading', { name: REVIEW_HEADING }).count(), 0);
    assert.equal(await addressField(page).inputValue(), '');
    assert.equal((await page.locator('body').innerText()).includes('example.com'), false);
  });

  test('AC-5 held personal confirmation read rejects a workspace switch', async t => {
    const page = await openPage(t);
    const api = await installApiMocks(page);
    await openReview(page, api);
    const hold = createHold();
    api.workspaceHold = hold;
    await page.getByRole('button', { name: 'Confirm destination' }).click();
    await hold.started;
    api.workspaceState = 'sample';
    hold.markReleased();

    await page.getByText('Demo session changed').waitFor();
    assert.equal(await page.evaluate(key => sessionStorage.getItem(key), STORAGE_KEY), null);
    assert.equal(await page.getByRole('heading', { name: CONFIRMED_HEADING }).count(), 0);
    assert.equal(await page.getByRole('heading', { name: REVIEW_HEADING }).count(), 0);
    assert.equal(await addressField(page).inputValue(), '');
    assert.equal((await page.locator('body').innerText()).includes('example.com'), false);
  });

  test('AC-6 focus returns to the review heading after a session recheck', async t => {
    const page = await openPage(t);
    const api = await installApiMocks(page);
    await openReview(page, api);
    await page.getByRole('button', { name: 'Confirm destination' }).focus();
    const hold = createHold();
    api.workspaceHold = hold;
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await hold.started;
    await page.getByText('Checking your demo session…').waitFor();
    hold.markReleased();
    await page.getByRole('heading', { name: REVIEW_HEADING }).waitFor();

    const focused = await page.evaluate(() => {
      const element = document.activeElement;
      if (!(element instanceof HTMLElement)) return null;
      const style = getComputedStyle(element);
      return {
        text: element.textContent?.trim() ?? '',
        outlineStyle: style.outlineStyle,
        outlineWidth: Number.parseFloat(style.outlineWidth),
      };
    });
    assert.equal(focused?.text, REVIEW_HEADING);
    assert.equal(focused?.outlineStyle, 'solid');
    assert.ok((focused?.outlineWidth ?? 0) >= 3);
  });

  test('AC-6 marker and availability retries restore visible keyboard focus', async t => {
    const page = await openPage(t);
    const api = await installApiMocks(page);
    await seedDraftInitScript(page, 'login');
    api.markerStatus = 500;
    await page.goto('/login/');
    const entryRetry = page.getByRole('button', { name: 'Try again' });
    await entryRetry.waitFor();
    await entryRetry.focus();
    api.markerStatus = 204;
    await entryRetry.press('Enter');
    await page.getByRole('button', { name: 'Enter demo workspace' }).waitFor();
    assert.equal(
      await page.evaluate(() => document.activeElement?.textContent?.trim()),
      'Enter demo workspace',
    );

    const generatorPage = await openPage(t);
    const generatorApi = await installApiMocks(generatorPage);
    generatorApi.markerStatus = 500;
    await generatorPage.goto('/');
    await generatorPage.getByRole('radio', { name: /^Editable/ }).check();
    const availabilityRetry = generatorPage.getByRole('button', { name: 'Try again' });
    await availabilityRetry.waitFor();
    await availabilityRetry.focus();
    generatorApi.markerStatus = 204;
    await availabilityRetry.press('Enter');
    await generatorPage.getByRole('button', { name: 'Sign up', exact: true }).waitFor();
    assert.equal(
      await generatorPage.evaluate(() => document.activeElement?.textContent?.trim()),
      'Sign up',
    );
  });
});
