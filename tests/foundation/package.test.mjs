/* global HTMLElement, document, getComputedStyle */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const project = `switchqr-foundation-${randomUUID()}`;
const hosted = `${project}-hosted`;
const baseURL = 'http://127.0.0.1:3000';
const env = { ...process.env, COMPOSE_DISABLE_ENV_FILE: '1' };
for (const name of ['PUBLIC_ORIGIN', 'DEMO_BIND_ADDRESS', 'DEMO_PUBLISHED_PORT']) {
  delete env[name];
}

function docker(args, expectedStatus = 0, timeout = 180_000) {
  const result = spawnSync('docker', args, { encoding: 'utf8', env, timeout });
  if (result.error) throw result.error;
  assert.equal(result.status, expectedStatus, `docker ${args.join(' ')}\n${result.stderr}`);
  return { stdout: result.stdout.trim(), stderr: result.stderr.trim() };
}

function compose(args, expectedStatus, timeout) {
  return docker(
    ['compose', '-f', 'docker-compose.yml', '-p', project, ...args],
    expectedStatus,
    timeout,
  );
}

function heading(level, text) {
  const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`<h${level}(?:\\s[^>]*)?>${escaped}</h${level}>`);
}

const homeHeading = heading(1, 'Create your QR code');
const notFoundHeading = heading(1, 'Page not found');

function request(path, method = 'GET', headers = {}) {
  return fetch(new URL(path, baseURL), {
    method,
    headers,
    redirect: 'manual',
    signal: AbortSignal.timeout(5000),
  });
}

async function waitForHealth() {
  for (let attempt = 0; attempt < 40; attempt++) {
    const response = await request('/health').catch(() => undefined);
    if (response?.ok) {
      assert.deepEqual(await response.json(), { status: 'ok' });
      return;
    }
    await response?.body?.cancel();
    await delay(250);
  }
  assert.fail('The packaged server did not become ready on port 3000');
}

describe('foundation Docker package', () => {
  let started = false;

  before(async () => {
    started = true;
    compose(['up', '--build', '-d', '--wait', 'app'], 0, 300_000);
    await waitForHealth();
  });

  after(() => {
    if (!started) return;
    compose(['down', '--volumes', '--rmi', 'local']);
    const label = `label=com.docker.compose.project=${project}`;
    assert.equal(docker(['ps', '-aq', '--filter', label]).stdout, '', 'Compose containers remain');
    assert.equal(
      docker(['network', 'ls', '-q', '--filter', label]).stdout,
      '',
      'Compose networks remain',
    );
    assert.equal(
      docker(['volume', 'ls', '-q', '--filter', label]).stdout,
      '',
      'Compose volumes remain',
    );
    assert.equal(
      docker(['image', 'ls', '-q', '--filter', `reference=${project}-app:latest`]).stdout,
      '',
      'The Compose image tag remains',
    );
  });

  test('AC-1 the default demo package serves loopback with one nonroot Node process', () => {
    const config = JSON.parse(compose(['config', '--format', 'json']).stdout);
    assert.deepEqual(Object.keys(config.services), ['app']);
    assert.equal(config.services.app.build.target, 'demo');
    assert.deepEqual(config.services.app.environment, { PUBLIC_ORIGIN: 'http://localhost:3000' });
    assert.equal(compose(['port', 'app', '3000']).stdout, '127.0.0.1:3000');

    const ids = compose(['ps', '--status', 'running', '-q']).stdout.split(/\r?\n/);
    assert.equal(ids.length, 1);
    assert.ok(ids[0]);
    const processes = docker(['top', ids[0], '-eo', 'pid,args']).stdout.split(/\r?\n/).slice(1);
    assert.equal(processes.length, 1);
    assert.match(processes[0], /^\s*\d+\s+node(?:\s|$)/);

    const root = JSON.parse(readFileSync('package.json', 'utf8'));
    const pin = readFileSync('.node-version', 'utf8').trim();
    assert.equal(root.engines.node, pin);
    assert.equal(compose(['exec', '-T', 'app', 'node', '-p', 'process.version']).stdout, `v${pin}`);
    assert.ok(Number(compose(['exec', '-T', 'app', 'node', '-p', 'process.getuid()']).stdout) > 0);
  });

  test('AC-2 the homepage revalidates and every referenced hashed asset loads', async () => {
    const response = await request('/');
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^text\/html/);
    assert.match(response.headers.get('cache-control'), /\bno-cache\b|\bmust-revalidate\b/);
    const html = await response.text();
    assert.match(html, homeHeading);
    const assets = [...new Set(html.match(/\/_next\/static\/[^"\\<>\s]+\.(?:js|css)/g))];
    assert.ok(assets.some(asset => asset.endsWith('.css')));
    assert.ok(assets.some(asset => asset.endsWith('.js')));
    for (const asset of assets) {
      const result = await request(asset);
      assert.equal(result.status, 200, asset);
      assert.match(result.headers.get('cache-control'), /\bimmutable\b/);
      assert.match(
        result.headers.get('content-type'),
        asset.endsWith('.css') ? /^text\/css/ : /javascript/,
      );
      assert.ok((await result.arrayBuffer()).byteLength, asset);
    }
  });

  test('AC-2 repeated health requests return the same readiness contract', async () => {
    for (let count = 0; count < 2; count++) {
      const response = await request('/health');
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type'), /^application\/json/);
      assert.deepEqual(await response.json(), { status: 'ok' });
    }
  });

  test('AC-2 unknown pages return the exported recovery page', async () => {
    for (const path of [
      '/missing-page',
      '/missing-page/?tab=1',
      '/gone.html',
      '/old/index.html',
      '/old.HTM',
    ]) {
      const response = await request(path, 'GET', { Accept: 'text/html' });
      assert.equal(response.status, 404, path);
      assert.match(response.headers.get('content-type'), /^text\/html/, path);
      assert.match(await response.text(), notFoundHeading);
    }
  });

  test('AC-2 HEAD requests to missing HTML pages return recovery headers without a body', async () => {
    for (const path of ['/gone.html', '/old/index.html?tab=1', '/old.HTM']) {
      const response = await request(path, 'HEAD', { Accept: 'text/html' });
      assert.equal(response.status, 404, path);
      assert.match(response.headers.get('content-type'), /^text\/html/, path);
      assert.equal(response.headers.get('cache-control'), 'no-cache', path);
      assert.equal(await response.text(), '', path);
    }
  });

  test('AC-2 exported error pages keep status 404 when requested directly', async () => {
    for (const path of [
      '/404',
      '/404/',
      '/404.html',
      '/404/index.html',
      '/_not-found',
      '/_not-found/',
      '/_not-found/index.html',
      '/%34%30%34.html?tab=1',
    ]) {
      const response = await request(path);
      assert.equal(response.status, 404, path);
      assert.match(response.headers.get('content-type'), /^text\/html/);
      assert.match(await response.text(), notFoundHeading);

      const head = await request(path, 'HEAD');
      assert.equal(head.status, 404, path);
      assert.equal(await head.text(), '');
    }

    for (const path of ['/404.html', '/missing-page']) {
      const response = await request(path, 'GET', { Range: 'bytes=0-8' });
      assert.equal(response.status, 404, path);
      assert.match(await response.text(), notFoundHeading);
    }
  });

  test('AC-2 direct error pages keep status 404 on conditional and partial requests', async () => {
    const path = '/404.html?source=printed-link';
    const initial = await request(path);
    assert.equal(initial.status, 404);
    const etag = initial.headers.get('etag');
    assert.ok(etag);
    await initial.body?.cancel();

    const conditional = await request(path, 'GET', { 'If-None-Match': etag });
    assert.equal(conditional.status, 404);
    assert.match(conditional.headers.get('cache-control'), /\bno-cache\b/);
    assert.match(await conditional.text(), notFoundHeading);

    const head = await request(path, 'HEAD', { Range: 'bytes=0-8' });
    assert.equal(head.status, 404);
    assert.equal(head.headers.get('content-range'), null);
    assert.equal(await head.text(), '');
  });

  test('AC-2 missing assets keep the export out of the response', async () => {
    for (const path of [
      '/_next/static',
      '/_next/static/',
      '/_next/static/missing.css',
      '/_next/static/missing.html',
      '/missing.css',
    ]) {
      const response = await request(path);
      assert.equal(response.status, 404, path);
      assert.match(response.headers.get('content-type'), /^text\/plain/);
      await response.body?.cancel();
    }
  });

  test('AC-2 unmatched API requests return the JSON error contract', async () => {
    for (const path of ['/api', '/api/missing']) {
      const response = await request(path);
      assert.equal(response.status, 404, path);
      assert.match(response.headers.get('content-type'), /^application\/json/);
      assert.equal((await response.json()).code, 'NOT_FOUND');
    }
  });

  test('AC-2 unknown redirect paths return uncached 404s for GET and HEAD', async () => {
    for (const path of ['/r', '/r/missing']) {
      for (const method of ['GET', 'HEAD']) {
        const response = await request(path, method);
        assert.equal(response.status, 404, `${method} ${path}`);
        assert.equal(response.headers.get('cache-control'), 'no-store');
        assert.match(response.headers.get('content-type'), /^text\/plain/);
        const body = await response.text();
        if (method === 'HEAD') assert.equal(body, '');
      }
    }
  });

  for (const setting of ['PORT', 'PUBLIC_ORIGIN']) {
    test(`AC-4 the demo package rejects an invalid ${setting} and redacts its value`, () => {
      const value = 'private-invalid-setting';
      const { stdout, stderr } = compose(
        ['run', '--rm', '--no-deps', '-e', `${setting}=${value}`, 'app'],
        1,
        30_000,
      );
      assert.ok(stderr.includes(`Invalid configuration: ${setting}`));
      assert.ok(!`${stdout}\n${stderr}`.includes(value));
    });
  }

  test('AC-4 the default origin and named volume survive container recreation', async () => {
    const id = compose(['ps', '-q', 'app']).stdout;
    const [container] = JSON.parse(docker(['inspect', id]).stdout);
    assert.ok(container.Config.Env.includes('PUBLIC_ORIGIN=http://localhost:3000'));
    assert.ok(
      container.Mounts.some(
        mount =>
          mount.Type === 'volume' &&
          mount.Name === `${project}_demo-data` &&
          mount.Destination === '/app/data',
      ),
    );
    compose([
      'exec',
      '-T',
      'app',
      'node',
      '-e',
      "require('node:fs').writeFileSync('/app/data/foundation-marker', 'retained', { flag: 'wx' })",
    ]);

    compose(['up', '-d', '--no-build', '--force-recreate', '--wait', 'app']);
    assert.notEqual(compose(['ps', '-q', 'app']).stdout, id);
    await waitForHealth();
    const marker = compose([
      'exec',
      '-T',
      'app',
      'node',
      '-p',
      "require('node:fs').readFileSync('/app/data/foundation-marker', 'utf8')",
    ]).stdout;
    assert.equal(marker, 'retained');
  });

  describe('AC-2 browser navigation', () => {
    let browser;

    before(async () => {
      browser = await chromium.launch({ executablePath: process.env.SWITCHQR_BROWSER_EXECUTABLE });
    });

    after(async () => {
      await browser?.close();
    });

    const entryJourneys = [
      {
        label: 'Sign up',
        stage: 'signup',
        path: '/signup/',
        heading: 'Sign up for your editable draft',
      },
      {
        label: 'Log in',
        stage: 'login',
        path: '/login/',
        heading: 'Log in to your editable draft',
      },
    ];
    for (const journey of entryJourneys) {
      test(`AC-1, AC-2, AC-3, AC-4 the packaged demo carries a ${journey.stage} draft to review without creating a code`, async t => {
        // The demo checks the Origin header against PUBLIC_ORIGIN (http://localhost:3000).
        const page = await browser.newPage({ baseURL: 'http://localhost:3000' });
        t.after(() => page.close());
        const destination = 'https://example.com/菜单?lang=中文#top';
        const codes = async () =>
          (await page.evaluate(async () => (await fetch('/api/workspace')).json())).codes.length;
        await page.goto('/');
        await page.getByRole('textbox', { name: 'Website address' }).fill(destination);
        await page.getByRole('radio', { name: /^Editable/ }).check();
        await page.getByRole('button', { name: journey.label, exact: true }).click();
        await page.waitForURL(url => url.pathname === journey.path);
        await page.getByRole('heading', { name: journey.heading }).waitFor();
        assert.equal((await page.locator('body').innerText()).includes('example.com'), false);
        const stored = await page.evaluate(() =>
          JSON.parse(sessionStorage.getItem('switchqr.editable.website.v1')),
        );
        assert.equal(stored.destination, destination);
        assert.equal(stored.stage, journey.stage);
        await page.getByRole('button', { name: 'Enter demo workspace' }).click();
        await page.waitForURL(url => url.pathname === '/');
        await page
          .getByRole('heading', { name: 'Use this destination for your editable QR?' })
          .waitFor();
        assert.equal(
          await page.getByRole('textbox', { name: 'Website address' }).inputValue(),
          destination,
        );
        assert.equal(await page.locator('.draft-review__host').innerText(), 'example.com');
        assert.equal(await page.getByRole('button', { name: 'Download QR' }).isDisabled(), true);
        assert.equal(await codes(), 0);
        await page.getByRole('button', { name: 'Confirm destination' }).click();
        await page
          .getByRole('heading', { name: 'Destination confirmed. No QR code has been created.' })
          .waitFor();
        assert.equal(await codes(), 0);
        assert.equal(
          await page.evaluate(() => sessionStorage.getItem('switchqr.editable.website.v1')),
          null,
        );
      });
    }

    const pages = [
      {
        path: '/',
        status: 200,
        heading: 'Create your QR code',
        link: 'Service health',
        target: '/health',
      },
      {
        path: '/missing-page',
        status: 404,
        heading: 'Page not found',
        link: 'Go to the homepage',
        target: '/',
      },
    ];
    for (const colorScheme of ['light', 'dark']) {
      for (const width of [360, 768, 1440]) {
        for (const route of pages) {
          test(`${route.path} works by keyboard at ${width}px in ${colorScheme} mode`, async t => {
            const page = await browser.newPage({
              baseURL,
              colorScheme,
              viewport: { width, height: 900 },
            });
            t.after(() => page.close());

            const response = await page.goto(route.path);
            assert.equal(response?.status(), route.status);
            await page.bringToFront();
            assert.ok(
              await page
                .getByRole('main')
                .getByRole('heading', { level: 1, name: route.heading })
                .isVisible(),
            );
            assert.equal(await page.locator('html').getAttribute('lang'), 'en');
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);

            const readFocus = () =>
              page.evaluate(() => {
                const element = document.activeElement;
                if (!(element instanceof HTMLElement)) return null;
                const style = getComputedStyle(element);
                return {
                  text: element.textContent?.trim() ?? '',
                  visible:
                    element.matches(':focus-visible') &&
                    style.outlineStyle !== 'none' &&
                    Number.parseFloat(style.outlineWidth) > 0,
                  height: element.getBoundingClientRect().height,
                };
              });

            await page.keyboard.press('Tab');
            const skip = await readFocus();
            assert.ok(skip?.visible, 'Skip link needs visible keyboard focus');
            assert.ok(skip.height >= 44, 'Skip link needs a 44px target');

            await page.keyboard.press('Tab');
            const wordmark = await readFocus();
            assert.equal(wordmark?.text, 'SwitchQR');
            assert.ok(wordmark.visible, 'SwitchQR needs visible keyboard focus');
            assert.ok(wordmark.height >= 44, 'SwitchQR needs a 44px target');

            let target = null;
            for (let step = 0; step < 12; step++) {
              await page.keyboard.press('Tab');
              const focus = await readFocus();
              assert.ok(focus?.visible, `focus needs a visible outline at step ${step}`);
              if (focus.text === route.link) {
                target = focus;
                break;
              }
            }
            assert.ok(target, `${route.link} is reachable by keyboard`);
            assert.ok(target.height >= 44, `${route.link} needs a 44px target`);
            await Promise.all([page.waitForURL(route.target), page.keyboard.press('Enter')]);
          });
        }
      }
    }
  });

  test('the demo process exits cleanly when Compose sends SIGTERM', () => {
    const id = compose(['ps', '--status', 'running', '-q', 'app']).stdout;
    assert.ok(id);
    compose(['stop', '--timeout', '3', 'app'], 0, 15_000);
    assert.equal(docker(['inspect', '--format', '{{.State.ExitCode}}', id]).stdout, '0');
  });
});

test('the default hosted image excludes demo files and rejects demo startup', t => {
  docker(['build', '-t', hosted, '.'], 0, 300_000);
  t.after(() => {
    docker(['image', 'rm', '--no-prune', hosted]);
    assert.equal(
      docker(['image', 'ls', '-q', '--filter', `reference=${hosted}:latest`]).stdout,
      '',
      'The hosted image tag remains',
    );
  });
  const run = ['run', '--rm', '--network', 'none'];
  const { stdout } = docker([
    ...run,
    '--entrypoint',
    'node',
    hosted,
    '-p',
    "require('node:fs').readdirSync('/app/dist').includes('main.demo.js') || require('node:fs').existsSync('/app/data')",
  ]);
  assert.equal(stdout, 'false');
  for (const [options, setting] of [
    [[], 'PUBLIC_ORIGIN'],
    [['-e', 'APP_MODE=demo'], 'APP_MODE'],
  ]) {
    const result = docker([...run, ...options, hosted], 1, 30_000);
    assert.equal(result.stderr, `Invalid configuration: ${setting}`);
    assert.equal(result.stdout, '');
  }
});
