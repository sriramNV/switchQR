/* global document, getComputedStyle, HTMLAnchorElement, HTMLCanvasElement, Image, window, XMLSerializer */
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { JSDOM } from 'jsdom';
import { chromium } from 'playwright';

const outputDirectory = resolve('apps/web/out');
const jsQrPath = resolve('node_modules/jsqr/dist/jsQR.js');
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

const VALIDATION_MESSAGE =
  'Enter a full http:// or https:// web address, like https://example.com/menu.';
const CAPACITY_MESSAGE = 'This address is too long to fit in a QR code. Shorten it and try again.';
const EXPORT_FAILURE_MESSAGE = 'The QR code could not be downloaded. Try again.';
const VALID_ADDRESS = 'https://example.com/menu?x=1&y=2#top';
const DENSE_ADDRESS = `https://example.org/${'菜单'.repeat(300)}?lang=中文#今日`;
const LONG_ADDRESS = `https://example.org/${'a'.repeat(4096)}`;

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

describe('static website QR browser checks', () => {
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
      acceptDownloads: true,
      viewport: { width: 1440, height: 1000 },
      ...options,
    });
    await page.bringToFront();
    t.after(() => page.close());
    return page;
  }

  async function openHome(t, options = {}) {
    const page = await openPage(t, options);
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.addScriptTag({ path: jsQrPath });
    return page;
  }

  async function navigateClientSide(page, path) {
    // The homepage has no Next Link, so drive the root router context to get a client navigation.
    const pushed = await page.evaluate(target => {
      const fiberKey = Object.keys(document.body).find(key => key.startsWith('__reactFiber$'));
      if (!fiberKey) return false;
      let fiber = document.body[fiberKey];
      while (fiber.return) fiber = fiber.return;
      const seen = new Set();
      const stack = [fiber];
      while (stack.length > 0) {
        const node = stack.pop();
        if (!node || seen.has(node)) continue;
        seen.add(node);
        const value = node.memoizedProps?.value;
        if (
          value &&
          typeof value === 'object' &&
          typeof value.push === 'function' &&
          typeof value.replace === 'function'
        ) {
          value.push(target);
          return true;
        }
        if (node.child) stack.push(node.child);
        if (node.sibling) stack.push(node.sibling);
      }
      return false;
    }, path);
    assert.equal(pushed, true, 'Expected Next router context');
    await page.waitForURL(url => url.pathname === path);
  }

  function addressField(page) {
    return page.getByRole('textbox', { name: 'Website address' });
  }

  function downloadButton(page) {
    return page.getByRole('button', { name: 'Download QR' });
  }

  async function waitForPreview(page) {
    await page.locator('.qr-preview__code > svg').waitFor({ state: 'visible' });
  }

  async function downloadCurrent(page) {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      downloadButton(page).click(),
    ]);
    const filePath = await download.path();
    return {
      name: download.suggestedFilename(),
      bytes: readFileSync(filePath),
    };
  }

  async function decodeImage(page, bytes, mimeType) {
    const base64 = bytes.toString('base64');
    return page.evaluate(
      async ({ base64: encoded, mimeType: type }) => {
        const binary = atob(encoded);
        const raw = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index += 1) {
          raw[index] = binary.charCodeAt(index);
        }
        const url = URL.createObjectURL(new Blob([raw], { type }));
        try {
          const image = new Image();
          await new Promise((resolveLoad, rejectLoad) => {
            image.onload = resolveLoad;
            image.onerror = () => rejectLoad(new Error('Image failed to load'));
            image.src = url;
          });
          const naturalWidth = image.naturalWidth || 1024;
          const naturalHeight = image.naturalHeight || 1024;
          const attempts = [
            { width: naturalWidth, height: naturalHeight },
            {
              width: Math.min(naturalWidth, 768),
              height: Math.min(naturalHeight, 768),
            },
            {
              width: Math.min(naturalWidth, 512),
              height: Math.min(naturalHeight, 512),
            },
            // jsQR can miss a version 1 symbol with large modules at 512 px.
            {
              width: Math.min(naturalWidth, 384),
              height: Math.min(naturalHeight, 384),
            },
          ];
          const tried = new Set();
          for (const attempt of attempts) {
            const key = `${attempt.width}x${attempt.height}`;
            if (tried.has(key)) continue;
            tried.add(key);
            const canvas = document.createElement('canvas');
            canvas.width = attempt.width;
            canvas.height = attempt.height;
            const context = canvas.getContext('2d');
            if (!context) throw new Error('Missing canvas context');
            context.fillStyle = '#ffffff';
            context.fillRect(0, 0, attempt.width, attempt.height);
            context.drawImage(image, 0, 0, attempt.width, attempt.height);
            const pixels = context.getImageData(0, 0, attempt.width, attempt.height);
            const result = window.jsQR(pixels.data, attempt.width, attempt.height);
            if (result) {
              return {
                data: result.data,
                version: result.version,
                decodedWidth: attempt.width,
                decodedHeight: attempt.height,
                naturalWidth,
                naturalHeight,
              };
            }
          }
          return null;
        } finally {
          URL.revokeObjectURL(url);
        }
      },
      { base64, mimeType },
    );
  }

  async function inspectPng(page, bytes) {
    const base64 = bytes.toString('base64');
    return page.evaluate(async encoded => {
      const binary = atob(encoded);
      const raw = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) {
        raw[index] = binary.charCodeAt(index);
      }
      const url = URL.createObjectURL(new Blob([raw], { type: 'image/png' }));
      try {
        const image = new Image();
        await new Promise((resolveLoad, rejectLoad) => {
          image.onload = resolveLoad;
          image.onerror = () => rejectLoad(new Error('PNG failed to load'));
          image.src = url;
        });
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Missing canvas context');
        context.drawImage(image, 0, 0);
        const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
        let minX = width;
        let minY = height;
        let maxX = -1;
        let maxY = -1;
        for (let y = 0; y < height; y += 1) {
          for (let x = 0; x < width; x += 1) {
            const offset = (y * width + x) * 4;
            const luminance =
              0.2126 * data[offset] + 0.7152 * data[offset + 1] + 0.0722 * data[offset + 2];
            if (luminance < 128) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        const corners = [
          [0, 0],
          [width - 1, 0],
          [0, height - 1],
          [width - 1, height - 1],
        ].map(([x, y]) => {
          const offset = (y * width + x) * 4;
          return [data[offset], data[offset + 1], data[offset + 2]];
        });
        return {
          width,
          height,
          left: minX,
          right: width - 1 - maxX,
          top: minY,
          bottom: height - 1 - maxY,
          darkWidth: maxX - minX + 1,
          darkHeight: maxY - minY + 1,
          corners,
        };
      } finally {
        URL.revokeObjectURL(url);
      }
    }, base64);
  }

  function assertQuietZone(metrics, version) {
    const modulesPerSide = 17 + 4 * version;
    const moduleWidth = metrics.darkWidth / modulesPerSide;
    const moduleHeight = metrics.darkHeight / modulesPerSide;
    assert.ok(
      metrics.left >= 4 * moduleWidth - 1,
      `left quiet zone ${metrics.left}px < 4 modules (${moduleWidth}px each)`,
    );
    assert.ok(
      metrics.right >= 4 * moduleWidth - 1,
      `right quiet zone ${metrics.right}px < 4 modules (${moduleWidth}px each)`,
    );
    assert.ok(
      metrics.top >= 4 * moduleHeight - 1,
      `top quiet zone ${metrics.top}px < 4 modules (${moduleHeight}px each)`,
    );
    assert.ok(
      metrics.bottom >= 4 * moduleHeight - 1,
      `bottom quiet zone ${metrics.bottom}px < 4 modules (${moduleHeight}px each)`,
    );
    for (const corner of metrics.corners) {
      assert.deepEqual(corner, [255, 255, 255], 'Expected pure white corners');
    }
  }

  function inspectSvgGeometry(bytes) {
    const text = bytes.toString('utf8');
    const dom = new JSDOM(text, { contentType: 'image/svg+xml' });
    const documentNode = dom.window.document;
    assert.equal(documentNode.querySelector('parsererror'), null);
    const root = documentNode.documentElement;
    assert.equal(root.localName, 'svg');
    assert.equal(root.getAttribute('viewBox'), '0 0 29 29');
    const paper = root.querySelector(':scope > rect');
    assert.ok(paper, 'Missing white wrapper background');
    assert.equal(paper.getAttribute('width'), '29');
    assert.equal(paper.getAttribute('height'), '29');
    assert.equal(paper.getAttribute('fill')?.toLowerCase(), '#ffffff');
    const inner = root.querySelector(':scope > svg');
    assert.ok(inner, 'Missing nested QR symbol');
    assert.equal(inner.getAttribute('x'), '4');
    assert.equal(inner.getAttribute('y'), '4');
    assert.equal(inner.getAttribute('width'), '21');
    assert.equal(inner.getAttribute('height'), '21');
    assert.ok(inner.getAttribute('viewBox'), 'Inner coordinate system was not preserved');
    assert.ok(inner.querySelector('clipPath rect'), 'Missing rendered QR modules');
    return inner.getAttribute('viewBox');
  }

  test('AC-1, AC-2 validates input, clears previews and preserves valid payloads', async t => {
    const page = await openHome(t);
    const field = addressField(page);
    const download = downloadButton(page);

    await page.getByRole('heading', { level: 1, name: 'Create your QR code' }).waitFor();
    assert.equal(await page.getByRole('radio', { name: /^Static/ }).isChecked(), true);
    assert.equal(await page.getByRole('radio', { name: /^Editable/ }).isChecked(), false);
    const staticCopy = page.getByText('The printed address is fixed', { exact: false });
    assert.ok(await staticCopy.isVisible());
    assert.match(await staticCopy.innerText(), /printed address is fixed/i);
    const editableCopy = page.getByText('Free account required', { exact: false });
    assert.ok(await editableCopy.isVisible());
    assert.match(await editableCopy.innerText(), /change the destination after printing/i);

    assert.ok(await page.getByText('Enter a website address', { exact: true }).isVisible());
    assert.ok(await page.getByText('No code yet', { exact: true }).isVisible());
    assert.equal(await download.isDisabled(), true);
    const metaValues = () => page.locator('.qr-meta dd').allInnerTexts();
    assert.deepEqual(await metaValues(), ['Website', 'Static', 'Not set', 'PNG, 1024 × 1024 px']);

    const invalidValues = [
      'example.com/menu',
      'ftp://example.com/menu',
      'javascript:alert(1)',
      'data:text/plain,hello',
      'https://',
      'https:example.com',
      'http:/example.com',
      'https:///example.com',
      'https://?x=1',
      'https://#fragment',
      'https://@example.com',
      'https://example.com:65536/',
      'https://example.com/a\u007fb',
      'https://example.com/a\u00a0b',
      'https://exa mple.com/path',
      'https://example.com/a b',
      'https://example.com\\path',
      'https://user:pass@example.com/menu',
      'https://user@example.com/menu',
    ];
    for (const invalid of invalidValues) {
      await field.fill(invalid);
      await page.getByText(VALIDATION_MESSAGE, { exact: true }).waitFor();
      assert.equal(await field.getAttribute('aria-invalid'), 'true', invalid);
      const describedBy = (await field.getAttribute('aria-describedby')) ?? '';
      const ids = describedBy.split(/\s+/).filter(Boolean);
      const errorId = ids.find(id => id.endsWith('-error'));
      assert.ok(errorId, `${invalid} error id should be linked`);
      assert.equal(
        await page.locator(`#${errorId}`).innerText(),
        VALIDATION_MESSAGE,
        `${invalid} linked error text`,
      );
      assert.equal(await download.isDisabled(), true, invalid);
      assert.equal(await page.locator('.qr-preview__code > svg').count(), 0, invalid);
      assert.ok(await page.getByText('No code yet', { exact: true }).isVisible());
      assert.equal(await page.getByText('Check the website address').isVisible(), true);
    }

    const trimmed = `  ${VALID_ADDRESS}  `;
    await field.fill(trimmed);
    await waitForPreview(page);
    assert.ok(await page.getByText('Static QR', { exact: true }).isVisible());
    assert.equal(await page.locator('.qr-preview__placeholder').count(), 0);
    assert.deepEqual(await metaValues(), [
      'Website',
      'Static',
      VALID_ADDRESS,
      'PNG, 1024 × 1024 px',
    ]);
    assert.ok(
      await page
        .getByText('Test before printing. Scan the downloaded file before you send it to print.')
        .isVisible(),
    );
    assert.equal(await download.isDisabled(), false);
    assert.equal(await field.inputValue(), trimmed);

    const png = await downloadCurrent(page);
    assert.equal(png.name, 'switchqr.png');
    const decodedPng = await decodeImage(page, png.bytes, 'image/png');
    assert.equal(decodedPng?.data, VALID_ADDRESS);

    await field.fill('https://example.com/other');
    await waitForPreview(page);
    assert.equal(await page.locator('.qr-meta dd').nth(2).innerText(), 'https://example.com/other');

    await field.fill('');
    assert.ok(await page.getByText('Enter a website address', { exact: true }).isVisible());
    assert.equal(await page.locator('.qr-preview__code > svg').count(), 0);
    assert.equal(await download.isDisabled(), true);
    assert.deepEqual(await metaValues(), ['Website', 'Static', 'Not set', 'PNG, 1024 × 1024 px']);

    await field.fill('HTTP://EXAMPLE.COM/Path?Q=1#Frag');
    await waitForPreview(page);
    assert.equal(
      await page.locator('.qr-meta dd').nth(2).innerText(),
      'HTTP://EXAMPLE.COM/Path?Q=1#Frag',
    );
    const schemePng = await downloadCurrent(page);
    const decodedScheme = await decodeImage(page, schemePng.bytes, 'image/png');
    assert.equal(decodedScheme?.data, 'HTTP://EXAMPLE.COM/Path?Q=1#Frag');
  });

  test('AC-1, AC-4 Editable switches clear Static previews and demo marker only gates its link', async t => {
    const page = await openHome(t);
    const field = addressField(page);
    const download = downloadButton(page);

    assert.equal(await page.getByRole('link', { name: 'Open demo workspace' }).count(), 0);
    await field.fill(VALID_ADDRESS);
    await waitForPreview(page);
    await page.getByRole('radio', { name: /^Editable/ }).check();

    assert.equal(await page.locator('.qr-preview__code > svg').count(), 0);
    assert.ok(await page.getByText('Illustrative preview', { exact: true }).isVisible());
    assert.ok(await page.getByText('Editable preview', { exact: true }).first().isVisible());
    assert.match(
      await page
        .getByText('Download requires a saved Editable code.', { exact: false })
        .first()
        .innerText(),
      /Download requires a saved Editable code/,
    );
    assert.equal(await download.isDisabled(), true);
    assert.equal(await field.inputValue(), VALID_ADDRESS);
    assert.deepEqual(await page.locator('.qr-meta dd').allInnerTexts(), [
      'Website',
      'Editable',
      VALID_ADDRESS,
      'PNG, 1024 × 1024 px',
    ]);
    assert.match(
      await page.getByText('Free account required', { exact: false }).innerText(),
      /Free account required/,
    );
    assert.match(
      await page.getByText('The printed address is fixed', { exact: false }).innerText(),
      /printed address is fixed/i,
    );
    assert.equal(await page.getByRole('link', { name: 'Open demo workspace' }).count(), 0);

    await page.getByRole('radio', { name: /^Static/ }).check();
    await waitForPreview(page);
    assert.equal(await download.isDisabled(), false);
    const downloaded = await downloadCurrent(page);
    const decoded = await decodeImage(page, downloaded.bytes, 'image/png');
    assert.equal(decoded?.data, VALID_ADDRESS);

    const markedPage = await openPage(t);
    await markedPage.route('**/api/demo/session', route =>
      route.fulfill({ status: 204, body: '' }),
    );
    await markedPage.goto('/', { waitUntil: 'networkidle' });
    await markedPage.getByRole('link', { name: 'Open demo workspace' }).waitFor();
    assert.match(
      await markedPage.getByText('Free account required', { exact: false }).innerText(),
      /Free account required/,
    );
    assert.match(
      await markedPage.getByText('The printed address is fixed', { exact: false }).innerText(),
      /printed address is fixed/i,
    );
    const markedField = addressField(markedPage);
    await markedField.fill(VALID_ADDRESS);
    await waitForPreview(markedPage);
    await markedPage.getByRole('radio', { name: /^Editable/ }).check();
    assert.equal(await downloadButton(markedPage).isDisabled(), true);
    assert.ok(await markedPage.getByText('Illustrative preview', { exact: true }).isVisible());
    assert.equal(await markedPage.getByRole('link', { name: 'Open demo workspace' }).count(), 1);
    assert.equal(await markedField.inputValue(), VALID_ADDRESS);
    assert.equal(
      await markedPage.getByRole('link', { name: 'Open demo workspace' }).getAttribute('href'),
      '/demo/',
    );
  });

  async function switchDuringRender(t, demoAvailable) {
    const page = await openPage(t);
    if (demoAvailable) {
      await page.route('**/api/demo/session', route => route.fulfill({ status: 204 }));
    }
    await page.addInitScript(() => {
      const original = Blob.prototype.text;
      window.__qrDelayTextOnce = false;
      window.__qrTextHeld = false;
      window.__qrReleaseText = null;
      Blob.prototype.text = function () {
        if (!window.__qrDelayTextOnce) return original.call(this);
        window.__qrDelayTextOnce = false;
        window.__qrTextHeld = true;
        return new Promise((resolve, reject) => {
          window.__qrReleaseText = () => original.call(this).then(resolve, reject);
        });
      };
    });
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.addScriptTag({ path: jsQrPath });
    const field = addressField(page);
    const download = downloadButton(page);
    await page.evaluate(() => {
      window.__qrDelayTextOnce = true;
    });

    await field.fill(VALID_ADDRESS);
    await page.waitForFunction(() => window.__qrTextHeld === true);
    const status = page.locator('.qr-preview__placeholder[role="status"]');
    await status.waitFor();
    assert.ok(await page.getByText('Generating QR code', { exact: true }).isVisible());
    assert.equal(await page.locator('.qr-preview__code > svg').count(), 0);
    assert.equal(await download.isDisabled(), true);

    await page.getByRole('radio', { name: /^Editable/ }).check();
    assert.ok(await page.getByText('Illustrative preview', { exact: true }).isVisible());
    assert.equal(await page.locator('.qr-preview__code > svg').count(), 0);
    assert.equal(await field.inputValue(), VALID_ADDRESS);

    await page.evaluate(() => window.__qrReleaseText());
    await page.evaluate(
      () => new Promise(resolve => window.requestAnimationFrame(() => resolve())),
    );
    const demo = page.getByRole('link', { name: 'Open demo workspace' });
    assert.equal(await demo.isVisible(), demoAvailable);
    if (demoAvailable) assert.equal(await demo.getAttribute('href'), '/demo/');
    assert.ok(await page.getByText('Illustrative preview', { exact: true }).isVisible());
    assert.equal(await page.locator('.qr-preview__code > svg').count(), 0);
    assert.equal(await download.isDisabled(), true);
    assert.equal(await page.locator('.notice--error').count(), 0);

    await page.getByRole('radio', { name: /^Static/ }).check();
    await waitForPreview(page);
    const downloaded = await downloadCurrent(page);
    const decoded = await decodeImage(page, downloaded.bytes, 'image/png');
    assert.equal(decoded?.data, VALID_ADDRESS);
  }

  test('AC-1, AC-4 switching mode during a delayed render ignores the stale result', t =>
    switchDuringRender(t, false));

  test('AC-1, AC-4 demo entry does not restore a stale Static preview in Editable mode', t =>
    switchDuringRender(t, true));

  test('AC-2, AC-3 the smallest symbol has four clear modules in preview and print', async t => {
    const page = await openHome(t);
    const address = 'http://a.test';
    await addressField(page).fill(address);
    await waitForPreview(page);
    const preview = await page.getByRole('img', { name: 'QR code', exact: true }).screenshot();
    await page.getByRole('combobox', { name: 'PNG size' }).selectOption('512');
    const png = await downloadCurrent(page);
    for (const bytes of [preview, png.bytes]) {
      const decoded = await decodeImage(page, bytes, 'image/png');
      assert.equal(decoded?.data, address);
      assert.equal(decoded.version, 1);
      assertQuietZone(await inspectPng(page, bytes), decoded.version);
    }
  });

  test('AC-4 renderer loads with the page so offline generation needs no further request', async t => {
    const page = await openPage(t);
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.addScriptTag({ path: jsQrPath });
    const field = addressField(page);
    const download = downloadButton(page);

    const requests = [];
    page.on('request', request => {
      const protocol = new URL(request.url()).protocol;
      if (protocol !== 'blob:') requests.push(protocol);
    });
    await page.context().setOffline(true);
    await field.fill(VALID_ADDRESS);
    await waitForPreview(page);
    assert.equal(await page.locator('.notice--error').count(), 0);
    assert.equal(await download.isDisabled(), false);
    const downloaded = await downloadCurrent(page);
    const decoded = await decodeImage(page, downloaded.bytes, 'image/png');
    assert.equal(decoded?.data, VALID_ADDRESS);
    await page.getByRole('combobox', { name: 'Download format' }).selectOption('svg');
    const svg = await downloadCurrent(page);
    assert.equal((await decodeImage(page, svg.bytes, 'image/svg+xml'))?.data, VALID_ADDRESS);
    assert.deepEqual(requests, []);
  });

  test('AC-2, AC-3 PNG sizes and SVG decode to the same validated address', async t => {
    const page = await openHome(t);
    const field = addressField(page);
    const address = 'HtTpS://EXAMPLE.org/菜单/@shop?lang=中文&Q=%2F#今日';
    await field.fill('  ' + address + '  ');
    await waitForPreview(page);

    const preview = await page.getByRole('img', { name: 'QR code', exact: true }).screenshot();
    const decodedPreview = await decodeImage(page, preview, 'image/png');
    assert.equal(decodedPreview?.data, address);
    const formatSelect = page.getByRole('combobox', { name: 'Download format' });
    assert.equal(await formatSelect.inputValue(), 'png');
    const sizeSelect = page.getByRole('combobox', { name: 'PNG size' });
    assert.equal(await sizeSelect.inputValue(), '1024');

    for (const size of ['512', '1024', '2048']) {
      await sizeSelect.selectOption(size);
      await waitForPreview(page);
      assert.equal(
        await page.locator('.qr-meta dd').nth(3).innerText(),
        `PNG, ${size} × ${size} px`,
      );
      const downloaded = await downloadCurrent(page);
      assert.equal(downloaded.name, 'switchqr.png');
      assert.deepEqual(
        [...downloaded.bytes.subarray(0, 8)],
        [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
      );
      const decoded = await decodeImage(page, downloaded.bytes, 'image/png');
      assert.ok(decoded, `PNG ${size} should decode`);
      assert.equal(decoded.naturalWidth, Number(size));
      assert.equal(decoded.naturalHeight, Number(size));
      assert.equal(decoded.data, decodedPreview.data);
    }

    await formatSelect.selectOption('svg');
    await waitForPreview(page);
    assert.equal(await page.getByRole('combobox', { name: 'PNG size' }).count(), 0);
    assert.equal(await page.locator('.qr-meta dd').nth(3).innerText(), 'SVG, scalable');
    const svg = await downloadCurrent(page);
    assert.equal(svg.name, 'switchqr.svg');
    inspectSvgGeometry(svg.bytes);
    const decodedSvg = await decodeImage(page, svg.bytes, 'image/svg+xml');
    assert.ok(decodedSvg, 'SVG should decode');
    assert.equal(decodedSvg.data, decodedPreview.data);

    await formatSelect.selectOption('png');
    await sizeSelect.selectOption('512');
    await waitForPreview(page);
    const normalPng = await downloadCurrent(page);
    const normalDecoded = await decodeImage(page, normalPng.bytes, 'image/png');
    const normalMetrics = await inspectPng(page, normalPng.bytes);
    assertQuietZone(normalMetrics, normalDecoded.version);
  });

  test('AC-1, AC-2 dense preview enlarges to a decodable size at device pixel ratio 1', async t => {
    const page = await openHome(t, {
      deviceScaleFactor: 1,
      viewport: { width: 768, height: 1000 },
    });
    const field = addressField(page);
    await field.fill(DENSE_ADDRESS);
    await waitForPreview(page);

    const enlarge = page.getByRole('button', { name: 'Enlarge preview' });
    await enlarge.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Large QR preview' });
    await dialog.waitFor();
    const close = dialog.getByRole('button', { name: 'Close' });
    assert.equal(await close.evaluate(element => element === document.activeElement), true);
    for (let step = 0; step < 3; step++) {
      await page.keyboard.press('Tab');
      assert.equal(
        await dialog.evaluate(element => element.contains(document.activeElement)),
        true,
        'Tab stays inside the enlarged preview dialog',
      );
      await page.keyboard.press('Shift+Tab');
      assert.equal(
        await dialog.evaluate(element => element.contains(document.activeElement)),
        true,
        'Shift+Tab stays inside the enlarged preview dialog',
      );
    }
    const largeImage = page.locator('.qr-enlarge__code img');
    await largeImage.waitFor();
    await page.waitForFunction(() => {
      const image = document.querySelector('.qr-enlarge__code img');
      return Boolean(image?.complete && image.naturalWidth > 0);
    });
    const largeCode = page.locator('.qr-enlarge__code');
    const box = await largeCode.boundingBox();
    assert.equal(Math.round(box.width), 512);
    assert.equal(Math.round(box.height), 512);
    const screenshot = await largeCode.screenshot();
    const decoded = await decodeImage(page, screenshot, 'image/png');
    assert.ok(decoded, 'Enlarged dense preview should decode');
    assert.equal(decoded.data, DENSE_ADDRESS);

    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await enlarge.evaluate(element => element === document.activeElement), true);
  });

  test('AC-1 oversized addresses stay usable in both modes', async t => {
    const page = await openHome(t, { viewport: { width: 360, height: 800 } });
    const field = addressField(page);
    const huge = `https://example.org/${'a'.repeat(1048576)}`;
    await field.fill(huge);
    await page.getByText(CAPACITY_MESSAGE, { exact: true }).waitFor();

    await page.getByRole('radio', { name: /^Editable/ }).check();
    const summary = await page.locator('.qr-meta dd').nth(2).innerText();
    assert.ok(summary.length < 200, `Summary stays bounded, got ${summary.length} chars`);
    const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    assert.ok(pageHeight < 6000, `Editable page stays bounded, got ${pageHeight}px`);
    assert.equal(await field.inputValue(), huge);

    await page.getByRole('radio', { name: /^Static/ }).check();
    await page.getByText(CAPACITY_MESSAGE, { exact: true }).waitFor();
    assert.equal(await field.inputValue(), huge);
    await page.getByRole('radio', { name: /^Editable/ }).check();
    assert.equal(await page.locator('.qr-meta dd').nth(2).innerText(), summary);

    const emojiHuge = `https://example.org/a${'🍎'.repeat(620)}`;
    await field.fill(emojiHuge);
    const emojiSummary = await page.locator('.qr-meta dd').nth(2).innerText();
    assert.ok(emojiSummary.length < 200, `Emoji summary stays bounded, got ${emojiSummary.length}`);
    assert.equal(emojiSummary.isWellFormed(), true, 'Summary keeps complete Unicode characters');
    assert.doesNotMatch(emojiSummary, /\uFFFD/);
    assert.ok(
      emojiSummary.startsWith(`https://example.org/a${'🍎'.repeat(59)}…`),
      'Shortened prefix ends on a complete character',
    );
    assert.equal(await field.inputValue(), emojiHuge);

    await field.fill(VALID_ADDRESS);
    await page.getByRole('radio', { name: /^Static/ }).check();
    await waitForPreview(page);
    assert.equal(await page.locator('.qr-meta dd').nth(2).innerText(), VALID_ADDRESS);
    await page.getByRole('radio', { name: /^Editable/ }).check();
    assert.equal(await page.locator('.qr-meta dd').nth(2).innerText(), VALID_ADDRESS);
  });

  test('AC-5 joined Unicode sequences stay inside the layout and download intact', async t => {
    const page = await openHome(t);
    const field = addressField(page);
    const joined = `https://example.org/a${'👨\u200d'.repeat(80)}👩`;
    await field.fill(joined);
    await waitForPreview(page);

    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await waitForPreview(page);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        true,
        `No horizontal overflow at ${width}px with a joined sequence`,
      );
      await page.getByRole('radio', { name: /^Editable/ }).check();
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        true,
        `No horizontal overflow at ${width}px with a joined sequence in Editable mode`,
      );
      const summary = await page.locator('.qr-meta dd').nth(2).innerText();
      assert.equal(summary, joined);
      assert.equal(summary.isWellFormed(), true);
      await page.getByRole('radio', { name: /^Static/ }).check();
      await waitForPreview(page);
    }

    const png = await downloadCurrent(page);
    const decoded = await decodeImage(page, png.bytes, 'image/png');
    assert.equal(decoded?.data, joined);

    const families = '👨\u200d👩\u200d👧\u200d👦';
    const oversized = `https://example.org/${families.repeat(100)}`;
    await field.fill(oversized);
    await page.getByText(CAPACITY_MESSAGE, { exact: true }).waitFor();
    await page.getByRole('radio', { name: /^Editable/ }).check();
    const shortened = await page.locator('.qr-meta dd').nth(2).innerText();
    assert.equal(shortened, `https://example.org/${families.repeat(12)}… (shortened)`);
    assert.equal(shortened.isWellFormed(), true);
    assert.doesNotMatch(shortened, /\uFFFD/);
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        true,
        `No horizontal overflow at ${width}px with a shortened joined sequence`,
      );
    }
  });

  test('AC-5 enlarged preview failures keep the preview, download and keyboard retry', async t => {
    const page = await openHome(t);
    const field = addressField(page);
    const download = downloadButton(page);
    const enlarge = page.getByRole('button', { name: 'Enlarge preview' });
    const dialog = page.getByRole('dialog', { name: 'Large QR preview' });
    const failure = dialog.getByRole('alert').filter({ hasText: 'Unable to enlarge the QR code' });
    const retry = dialog.getByRole('button', { name: 'Try again' });

    await page.evaluate(() => {
      const create = URL.createObjectURL.bind(URL);
      const revoke = URL.revokeObjectURL.bind(URL);
      const active = new Set();
      window.__qrEnlargeMode = 'ok';
      window.__qrActiveSvgUrls = () => active.size;
      URL.createObjectURL = blob => {
        if (blob.type === 'image/svg+xml' && window.__qrEnlargeMode === 'throw') {
          window.__qrEnlargeMode = 'ok';
          throw new Error('Forced Blob URL failure');
        }
        if (blob.type === 'image/svg+xml' && window.__qrEnlargeMode === 'corrupt') {
          window.__qrEnlargeMode = 'ok';
          blob = new Blob(['<svg xmlns="http://www.w3.org/2000/svg"><broken'], {
            type: 'image/svg+xml',
          });
        }
        const url = create(blob);
        if (blob.type === 'image/svg+xml') active.add(url);
        return url;
      };
      URL.revokeObjectURL = url => {
        active.delete(url);
        revoke(url);
      };
    });

    await field.fill(VALID_ADDRESS);
    await waitForPreview(page);

    await page.evaluate(() => {
      window.__qrEnlargeMode = 'throw';
    });
    await enlarge.click();
    await dialog.waitFor();
    await failure.waitFor();
    assert.match(await failure.innerText(), /original preview and download are still available/);
    assert.equal(await page.locator('.qr-preview__code > svg').count(), 1);
    assert.equal(await download.isDisabled(), false);
    assert.equal(await page.evaluate(() => window.__qrActiveSvgUrls()), 0);
    assert.equal(await retry.evaluate(element => element === document.activeElement), true);

    await retry.click();
    const largeImage = page.locator('.qr-enlarge__code img');
    await largeImage.waitFor();
    await page.waitForFunction(() => {
      const image = document.querySelector('.qr-enlarge__code img');
      return Boolean(image?.complete && image.naturalWidth > 0);
    });
    assert.equal(await failure.count(), 0);
    assert.equal(await page.evaluate(() => window.__qrActiveSvgUrls()), 1);
    assert.equal(
      await dialog
        .getByRole('button', { name: 'Close' })
        .evaluate(element => element === document.activeElement),
      true,
    );
    const largeCode = page.locator('.qr-enlarge__code');
    const enlarged = await decodeImage(page, await largeCode.screenshot(), 'image/png');
    assert.equal(enlarged?.data, VALID_ADDRESS);

    await dialog.getByRole('button', { name: 'Close' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => window.__qrActiveSvgUrls() === 0);
    assert.equal(await enlarge.evaluate(element => element === document.activeElement), true);

    await page.evaluate(() => {
      window.__qrEnlargeMode = 'corrupt';
    });
    await enlarge.click();
    await dialog.waitFor();
    await failure.waitFor();
    assert.equal(await page.evaluate(() => window.__qrActiveSvgUrls()), 0);
    assert.equal(await retry.evaluate(element => element === document.activeElement), true);
    await retry.click();
    await largeImage.waitFor();
    await page.waitForFunction(() => {
      const image = document.querySelector('.qr-enlarge__code img');
      return Boolean(image?.complete && image.naturalWidth > 0);
    });
    assert.equal(await failure.count(), 0);
    assert.equal(await page.evaluate(() => window.__qrActiveSvgUrls()), 1);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => window.__qrActiveSvgUrls() === 0);
    assert.equal(await enlarge.evaluate(element => element === document.activeElement), true);

    const downloaded = await downloadCurrent(page);
    const decoded = await decodeImage(page, downloaded.bytes, 'image/png');
    assert.equal(decoded?.data, VALID_ADDRESS);
  });

  test('AC-2, AC-3 enlarged preview isolates SVG IDs and releases Blob URLs', async t => {
    const page = await openHome(t);
    const field = addressField(page);
    const enlarge = page.getByRole('button', { name: 'Enlarge preview' });
    const dialog = page.getByRole('dialog', { name: 'Large QR preview' });
    const duplicateIds = () =>
      page.evaluate(() => {
        const ids = [...document.querySelectorAll('[id]')].map(element => element.id);
        return ids.filter((id, index) => ids.indexOf(id) !== index);
      });
    const activeSvgUrls = () => page.evaluate(() => window.__qrActiveSvgUrls());
    const waitForLargeImage = async () => {
      const image = page.locator('.qr-enlarge__code img');
      await image.waitFor();
      await page.waitForFunction(() => {
        const element = document.querySelector('.qr-enlarge__code img');
        return Boolean(element?.complete && element.naturalWidth > 0);
      });
      return image;
    };
    await page.evaluate(() => {
      const create = URL.createObjectURL.bind(URL);
      const revoke = URL.revokeObjectURL.bind(URL);
      const active = new Set();
      window.__qrActiveSvgUrls = () => active.size;
      URL.createObjectURL = blob => {
        const url = create(blob);
        if (blob.type === 'image/svg+xml') active.add(url);
        return url;
      };
      URL.revokeObjectURL = url => {
        active.delete(url);
        revoke(url);
      };
    });

    await field.fill(VALID_ADDRESS);
    await waitForPreview(page);
    assert.deepEqual(await duplicateIds(), []);
    const previewCode = page.locator('.qr-preview__code');
    const preview = await decodeImage(page, await previewCode.screenshot(), 'image/png');
    assert.equal(preview?.data, VALID_ADDRESS);

    await enlarge.click();
    await dialog.waitFor();
    assert.deepEqual(await duplicateIds(), [], 'Enlarged preview introduces no duplicate IDs');
    await waitForLargeImage();
    assert.equal(await activeSvgUrls(), 1);
    const largeCode = page.locator('.qr-enlarge__code');
    const large = await decodeImage(page, await largeCode.screenshot(), 'image/png');
    assert.equal(large?.data, VALID_ADDRESS);

    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => window.__qrActiveSvgUrls() === 0);
    assert.equal(await enlarge.evaluate(element => element === document.activeElement), true);

    const next = 'https://example.org/next-menu?x=1#top';
    await field.fill(next);
    await waitForPreview(page);
    assert.deepEqual(await duplicateIds(), []);
    const nextPreview = await decodeImage(page, await previewCode.screenshot(), 'image/png');
    assert.equal(nextPreview?.data, next);

    await enlarge.click();
    await dialog.waitFor();
    assert.deepEqual(await duplicateIds(), []);
    await waitForLargeImage();
    assert.equal(await activeSvgUrls(), 1);
    const nextLarge = await decodeImage(page, await largeCode.screenshot(), 'image/png');
    assert.equal(nextLarge?.data, next);
    await dialog.getByRole('button', { name: 'Close' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => window.__qrActiveSvgUrls() === 0);
    assert.equal(await enlarge.evaluate(element => element === document.activeElement), true);
  });

  test('AC-2, AC-3 dense Unicode URL fits and decodes from a 512 px PNG', async t => {
    const page = await openHome(t);
    const field = addressField(page);
    const download = downloadButton(page);

    await field.fill(DENSE_ADDRESS);
    await waitForPreview(page);
    assert.equal(await page.locator('.qr-meta dd').nth(2).innerText(), DENSE_ADDRESS);
    await page.getByRole('combobox', { name: 'PNG size' }).selectOption('512');
    await waitForPreview(page);
    const png = await downloadCurrent(page);
    assert.equal(png.name, 'switchqr.png');
    const decoded = await decodeImage(page, png.bytes, 'image/png');
    assert.ok(decoded, 'Dense PNG should decode');
    assert.equal(decoded.decodedWidth, 512);
    assert.equal(decoded.naturalWidth, 512);
    assert.equal(decoded.naturalHeight, 512);
    assert.equal(decoded.data, DENSE_ADDRESS);
    assert.equal(decoded.data.length, DENSE_ADDRESS.length);
    assert.match(decoded.data, /\?lang=中文#今日$/);
    const metrics = await inspectPng(page, png.bytes);
    assert.equal(metrics.width, 512);
    assert.equal(metrics.height, 512);
    assertQuietZone(metrics, decoded.version);
    assert.equal(await download.isDisabled(), false);
  });

  test('AC-2 capacity errors block download and recover after shortening', async t => {
    const page = await openHome(t);
    const field = addressField(page);
    const download = downloadButton(page);
    await field.fill(VALID_ADDRESS);
    await waitForPreview(page);

    await field.fill(LONG_ADDRESS);
    await page.getByText(CAPACITY_MESSAGE, { exact: true }).waitFor();
    assert.equal(await field.getAttribute('aria-invalid'), 'true');
    const describedBy = (await field.getAttribute('aria-describedby')) ?? '';
    const errorId = describedBy.split(/\s+/).find(id => id.endsWith('-error'));
    assert.ok(errorId);
    assert.equal(await page.locator(`#${errorId}`).innerText(), CAPACITY_MESSAGE);
    assert.equal(await page.locator('.qr-preview__code > svg').count(), 0);
    assert.ok(await page.getByText('Address is too long', { exact: true }).isVisible());
    assert.equal(await download.isDisabled(), true);
    assert.equal(await page.locator('.qr-meta dd').nth(2).innerText(), 'Too long for a QR code');

    const hugeStart = performance.now();
    await field.fill(`https://example.org/${'a'.repeat(1048576)}`);
    await page.getByText(CAPACITY_MESSAGE, { exact: true }).waitFor();
    assert.ok(
      performance.now() - hugeStart < 750,
      'Huge address should be rejected before QR rendering blocks input',
    );
    assert.equal(await download.isDisabled(), true);

    const alphanumeric = `HTTPS://EXAMPLE.ORG/${'A'.repeat(2500)}`;
    await field.fill(alphanumeric);
    await waitForPreview(page);
    assert.equal(await page.getByText(CAPACITY_MESSAGE, { exact: true }).count(), 0);
    assert.equal(await page.locator('.qr-meta dd').nth(2).innerText(), alphanumeric);
    assert.equal(await download.isDisabled(), false);

    const shorter = 'https://example.org/short';
    await field.fill(shorter);
    await waitForPreview(page);
    assert.equal(await page.getByText(CAPACITY_MESSAGE, { exact: true }).count(), 0);
    assert.equal(await field.getAttribute('aria-invalid'), null);
    assert.equal(await download.isDisabled(), false);
    assert.equal(await page.locator('.qr-meta dd').nth(2).innerText(), shorter);
    const png = await downloadCurrent(page);
    const decoded = await decodeImage(page, png.bytes, 'image/png');
    assert.equal(decoded?.data, shorter);
  });

  test('AC-4 address stays local and payload free across requests, console and storage', async t => {
    const page = await openPage(t);
    const requests = [];
    const consoleMessages = [];
    const pageErrors = [];
    page.on('request', request => {
      requests.push({
        url: request.url(),
        method: request.method(),
        postData: request.postData(),
      });
    });
    page.on('console', message => consoleMessages.push(message.text()));
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.addScriptTag({ path: jsQrPath });

    const field = addressField(page);
    const privateAddress = 'https://example.com/private-menu?token=secret-value-98781';
    const markers = ['private-menu', 'secret-value-98781'];
    await field.fill(privateAddress);
    await waitForPreview(page);
    await page.getByRole('combobox', { name: 'Download format' }).selectOption('svg');
    await waitForPreview(page);
    const svg = await downloadCurrent(page);
    assert.equal(svg.name, 'switchqr.svg');
    assert.ok(svg.bytes.length > 0);
    await page.getByRole('combobox', { name: 'Download format' }).selectOption('png');
    await page.getByRole('combobox', { name: 'PNG size' }).selectOption('512');
    await waitForPreview(page);
    const png = await downloadCurrent(page);
    assert.equal(png.name, 'switchqr.png');
    await field.fill('https://example.com/a b');
    await page.getByText(VALIDATION_MESSAGE, { exact: true }).waitFor();
    await field.fill(privateAddress);
    await waitForPreview(page);
    await page.getByRole('radio', { name: /^Editable/ }).check();
    await page.getByRole('radio', { name: /^Static/ }).check();
    await waitForPreview(page);
    await page.getByRole('button', { name: 'Download QR' }).waitFor();
    await page.waitForTimeout(100);

    for (const request of requests) {
      const parsed = new URL(request.url);
      assert.equal(parsed.origin, baseURL, `Unexpected request origin: ${request.url}`);
      assert.equal(request.method, 'GET', `Unexpected request method: ${request.url}`);
      assert.equal(parsed.search, '', `Query leaked into request: ${request.url}`);
      assert.equal(parsed.hash, '', `Fragment leaked into request: ${request.url}`);
      if (request.postData) {
        for (const marker of markers) assert.ok(!request.postData.includes(marker));
      }
      for (const marker of markers) {
        assert.ok(
          !request.url.includes(marker) && !request.url.includes(encodeURIComponent(marker)),
          `Destination leaked into request URL: ${request.url}`,
        );
      }
    }
    assert.ok(requests.some(request => request.url.includes('/api/demo/session')));
    for (const messages of [consoleMessages, pageErrors]) {
      for (const message of messages) {
        assert.ok(!message.includes(privateAddress), 'Destination leaked into console');
        for (const marker of markers) {
          assert.ok(
            !message.includes(marker),
            `Destination marker leaked into console: ${message}`,
          );
        }
      }
    }
    const pageState = await page.evaluate(async () => ({
      href: window.location.href,
      search: window.location.search,
      hash: window.location.hash,
      localStorage: Object.entries(window.localStorage),
      sessionStorage: Object.entries(window.sessionStorage),
      databases: await window.indexedDB.databases(),
      caches: await window.caches.keys(),
      cookie: document.cookie,
    }));
    assert.equal(pageState.href, `${baseURL}/`);
    assert.equal(pageState.search, '');
    assert.equal(pageState.hash, '');
    assert.deepEqual(pageState.localStorage, []);
    assert.deepEqual(pageState.sessionStorage, []);
    assert.deepEqual(pageState.databases, []);
    assert.deepEqual(pageState.caches, []);
    assert.deepEqual(await page.context().cookies(), []);
    assert.equal(pageState.cookie, '');

    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await addressField(page).inputValue(), '');
    assert.ok(await page.getByText('Enter a website address', { exact: true }).isVisible());
  });

  test('AC-4 delayed exports are ignored after input, mode, format and size changes', async t => {
    const page = await openHome(t);
    const field = addressField(page);
    const download = downloadButton(page);
    const formatSelect = page.getByRole('combobox', { name: 'Download format' });
    const sizeSelect = page.getByRole('combobox', { name: 'PNG size' });
    let downloads = 0;
    page.on('download', () => {
      downloads += 1;
    });

    await page.evaluate(() => {
      const original = HTMLCanvasElement.prototype.toBlob;
      const originalClick = HTMLAnchorElement.prototype.click;
      window.__qrHold = false;
      window.__qrPending = [];
      window.__qrLinkClicks = 0;
      window.__qrRestoreToBlob = () => {
        HTMLCanvasElement.prototype.toBlob = original;
      };
      HTMLAnchorElement.prototype.click = function () {
        window.__qrLinkClicks += 1;
        originalClick.call(this);
      };
      window.__qrArmHold = () => {
        window.__qrHold = true;
        window.__qrPending = [];
      };
      window.__qrReleaseBlob = () => {
        window.__qrHold = false;
        const pending = window.__qrPending.shift();
        if (!pending) throw new Error('No pending PNG conversion');
        return pending().then(
          () =>
            new Promise(resolve => {
              setTimeout(() => setTimeout(resolve, 0), 0);
            }),
        );
      };
      window.__qrPendingCount = () => window.__qrPending.length;
      HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
        if (window.__qrHold) {
          window.__qrPending.push(
            () =>
              new Promise(resolve => {
                original.call(
                  this,
                  blob => {
                    callback(blob);
                    resolve();
                  },
                  type,
                  quality,
                );
              }),
          );
          return;
        }
        original.call(this, callback, type, quality);
      };
    });

    async function waitForPendingBlob() {
      await page.waitForFunction(() => window.__qrPendingCount() === 1);
    }

    async function assertNoStaleDownloadOrError() {
      assert.equal(
        await page.evaluate(() => window.__qrLinkClicks),
        0,
        'No stale download link should be activated',
      );
      assert.equal(downloads, 0, 'No stale download should be triggered');
      assert.equal(await page.locator('.notice--error').count(), 0, 'No stale error should appear');
    }

    await field.fill(VALID_ADDRESS);
    await waitForPreview(page);

    for (const change of [
      {
        label: 'address',
        apply: async () => field.fill('https://example.com/next-menu'),
      },
      {
        label: 'mode',
        apply: async () => page.getByRole('radio', { name: /^Editable/ }).check(),
      },
      {
        label: 'format',
        apply: async () => formatSelect.selectOption('svg'),
      },
      {
        label: 'size',
        apply: async () => sizeSelect.selectOption('512'),
      },
    ]) {
      if (change.label !== 'address' && change.label !== 'mode') {
        await page.getByRole('radio', { name: /^Static/ }).check();
        await formatSelect.selectOption('png');
        await waitForPreview(page);
        await field.fill(VALID_ADDRESS);
        await waitForPreview(page);
      }
      if (change.label === 'mode') {
        await field.fill(VALID_ADDRESS);
        await waitForPreview(page);
      }
      if (change.label === 'address') {
        await page.getByRole('radio', { name: /^Static/ }).check();
        await formatSelect.selectOption('png');
        await field.fill(VALID_ADDRESS);
        await waitForPreview(page);
      }
      await page.evaluate(() => {
        window.__qrArmHold();
      });
      await download.click();
      await waitForPendingBlob();
      assert.equal(downloads, 0, `${change.label}: download waits for Blob`);
      await change.apply();
      await page.evaluate(() => window.__qrReleaseBlob());
      await assertNoStaleDownloadOrError();
      if (change.label === 'mode') {
        assert.ok(await page.getByText('Illustrative preview', { exact: true }).isVisible());
        await page.getByRole('radio', { name: /^Static/ }).check();
        await waitForPreview(page);
      }
      if (change.label === 'format') {
        assert.equal(await sizeSelect.count(), 0);
        await formatSelect.selectOption('png');
        await waitForPreview(page);
      }
      if (change.label === 'address') {
        await waitForPreview(page);
        assert.equal(
          await page.locator('.qr-meta dd').nth(2).innerText(),
          'https://example.com/next-menu',
        );
      }
      if (change.label === 'size') {
        await waitForPreview(page);
        assert.equal(await sizeSelect.inputValue(), '512');
      }
    }

    await page.getByRole('radio', { name: /^Static/ }).check();
    await formatSelect.selectOption('png');
    await field.fill(VALID_ADDRESS);
    await waitForPreview(page);
    await page.evaluate(() => {
      window.__qrRestoreToBlob();
    });
    const fresh = await downloadCurrent(page);
    assert.equal(downloads, 1);
    assert.equal(await page.evaluate(() => window.__qrLinkClicks), 1);
    const decoded = await decodeImage(page, fresh.bytes, 'image/png');
    assert.equal(decoded?.data, VALID_ADDRESS);
  });

  test('AC-4, AC-5 a late PNG failure cannot interrupt the next download', async t => {
    const page = await openHome(t);
    const field = addressField(page);
    const download = downloadButton(page);
    await field.fill(VALID_ADDRESS);
    await waitForPreview(page);
    await page.evaluate(() => {
      const pending = [];
      const original = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (callback, type) {
        pending.push(success => (success ? original.call(this, callback, type) : callback(null)));
      };
      window.pendingCount = () => pending.length;
      window.finishPng = success => pending.shift()(success);
    });

    await download.click();
    await page.waitForFunction(() => window.pendingCount() === 1);
    const replacement = 'https://example.org/new';
    await field.fill(replacement);
    await waitForPreview(page);
    await download.click();
    await page.waitForFunction(() => window.pendingCount() === 2);
    await page.evaluate(() => window.finishPng(false));
    assert.equal(await download.isDisabled(), true);
    assert.equal(await page.getByRole('alert').filter({ hasText: 'Download failed' }).count(), 0);

    const [file] = await Promise.all([
      page.waitForEvent('download'),
      page.evaluate(() => window.finishPng(true)),
    ]);
    const decoded = await decodeImage(page, readFileSync(await file.path()), 'image/png');
    assert.equal(decoded?.data, replacement);
    assert.equal(await download.isEnabled(), true);
    assert.equal(await page.getByText('Download failed').count(), 0);
  });

  test('AC-4 pending exports are ignored after the generator unmounts', async t => {
    const page = await openHome(t);
    const field = addressField(page);
    const download = downloadButton(page);
    const pageErrors = [];
    let downloads = 0;
    page.on('download', () => {
      downloads += 1;
    });
    page.on('pageerror', error => pageErrors.push(error.message));

    await field.fill(VALID_ADDRESS);
    await waitForPreview(page);
    await page.evaluate(() => {
      const pending = [];
      const original = HTMLCanvasElement.prototype.toBlob;
      const originalClick = HTMLAnchorElement.prototype.click;
      window.__qrLinkClicks = 0;
      HTMLAnchorElement.prototype.click = function () {
        window.__qrLinkClicks += 1;
        originalClick.call(this);
      };
      window.pendingCount = () => pending.length;
      window.finishPng = success => {
        const deliver = pending.shift();
        if (!deliver) throw new Error('No pending PNG conversion');
        return deliver(success).then(
          () =>
            new Promise(resolve => {
              setTimeout(() => setTimeout(resolve, 0), 0);
            }),
        );
      };
      HTMLCanvasElement.prototype.toBlob = function (callback, type) {
        pending.push(success => {
          if (!success) {
            callback(null);
            return Promise.resolve();
          }
          return new Promise(resolve => {
            original.call(
              this,
              blob => {
                callback(blob);
                resolve();
              },
              type,
            );
          });
        });
      };
    });

    await download.click();
    await page.waitForFunction(() => window.pendingCount() === 1);
    await navigateClientSide(page, '/design-system/');
    await page.getByRole('heading', { level: 1, name: 'Design system' }).waitFor();
    assert.equal(await page.locator('.generator').count(), 0);

    await page.evaluate(() => window.finishPng(true));
    assert.equal(
      await page.evaluate(() => window.__qrLinkClicks),
      0,
      'An export that resolves after unmount should not activate a download link',
    );
    assert.equal(downloads, 0, 'An export that resolves after unmount should not download');
    assert.deepEqual(pageErrors, []);
  });

  test('AC-5 keyboard navigation, linked errors, themes and responsive overflow', async t => {
    const page = await openHome(t);
    const field = addressField(page);
    const download = downloadButton(page);

    await field.fill('<invalid>');
    await page.getByText(VALIDATION_MESSAGE, { exact: true }).waitFor();
    assert.equal(await field.getAttribute('aria-invalid'), 'true');

    await field.fill(VALID_ADDRESS);
    await waitForPreview(page);

    await field.focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('name')), 'format');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('name')), 'size');
    await page.keyboard.press('Tab');
    assert.equal(
      await page
        .getByRole('button', { name: 'Enlarge preview' })
        .evaluate(element => element === document.activeElement),
      true,
    );
    await page.keyboard.press('Tab');
    assert.equal(await download.evaluate(element => element === document.activeElement), true);
    const focusStyle = await page.evaluate(() => {
      const element = document.activeElement;
      const style = getComputedStyle(element);
      return { outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth };
    });
    assert.notEqual(focusStyle.outlineStyle, 'none');
    assert.ok(Number.parseFloat(focusStyle.outlineWidth) > 0);

    await page.getByRole('radio', { name: /^Static/ }).focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.getByRole('radio', { name: /^Editable/ }).isChecked(), true);
    assert.ok(await page.getByText('Illustrative preview', { exact: true }).isVisible());
    assert.equal(await download.isDisabled(), true);
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.getByRole('radio', { name: /^Static/ }).isChecked(), true);
    await waitForPreview(page);
    assert.equal(await download.isDisabled(), false);

    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme });
      await waitForPreview(page);
      const colors = await page.evaluate(() => {
        const paper = document.querySelector('.qr-preview__code > svg > rect');
        const dots = document.querySelector('.qr-preview__code > svg > svg rect[fill]');
        const canvas = document.querySelector('.qr-preview__canvas');
        return {
          paperFill: paper ? getComputedStyle(paper).fill : null,
          dotsFill: dots ? getComputedStyle(dots).fill : null,
          canvasColor: canvas ? getComputedStyle(canvas).backgroundColor : null,
        };
      });
      assert.equal(colors.paperFill, 'rgb(255, 255, 255)', `${colorScheme} paper`);
      assert.equal(colors.dotsFill, 'rgb(0, 0, 0)', `${colorScheme} dots`);
      const downloaded = await downloadCurrent(page);
      const decoded = await decodeImage(page, downloaded.bytes, 'image/png');
      assert.equal(decoded?.data, VALID_ADDRESS, `${colorScheme} decode`);
    }

    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await waitForPreview(page);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        true,
        `No horizontal overflow at ${width}px with a ready preview`,
      );
      await page.getByRole('radio', { name: /^Editable/ }).check();
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        true,
        `No horizontal overflow at ${width}px in Editable mode`,
      );
      await page.getByRole('radio', { name: /^Static/ }).check();
      await waitForPreview(page);
    }
  });

  test('AC-5 enlarged preview keeps its focused action visible in short windows', async t => {
    const page = await openHome(t);
    const field = addressField(page);
    const enlarge = page.getByRole('button', { name: 'Enlarge preview' });
    const dialog = page.getByRole('dialog', { name: 'Large QR preview' });

    await field.fill(VALID_ADDRESS);
    await waitForPreview(page);

    async function assertCloseVisible(label) {
      const state = await page.evaluate(() => {
        const open = document.querySelector('dialog[open]');
        const button = open?.querySelector('[data-dialog-initial-focus]');
        if (!open || !button) return null;
        const dialogBox = open.getBoundingClientRect();
        const buttonBox = button.getBoundingClientRect();
        const style = getComputedStyle(button);
        return {
          focused: document.activeElement === button,
          inside:
            buttonBox.top >= dialogBox.top &&
            buttonBox.bottom <= dialogBox.bottom &&
            buttonBox.left >= dialogBox.left &&
            buttonBox.right <= dialogBox.right,
          outlineStyle: style.outlineStyle,
          outlineWidth: Number.parseFloat(style.outlineWidth),
        };
      });
      assert.ok(state, `${label}: dialog should be open with its initial focus control`);
      assert.equal(state.focused, true, `${label}: Close should keep focus`);
      assert.equal(state.inside, true, `${label}: Close should stay inside the visible dialog`);
      assert.notEqual(state.outlineStyle, 'none', `${label}: focus outline should be visible`);
      assert.ok(state.outlineWidth > 0, `${label}: focus outline should have width`);
    }

    for (const [width, height] of [
      [768, 600],
      [1440, 650],
    ]) {
      await page.setViewportSize({ width, height });
      await waitForPreview(page);
      await enlarge.focus();
      await page.keyboard.press('Enter');
      await dialog.waitFor();
      await page.locator('.qr-enlarge__code img').waitFor();
      await assertCloseVisible(`${width} x ${height} on open`);
      await page.keyboard.press('Tab');
      const content = dialog.getByRole('region', { name: 'Enlarged QR content' });
      assert.equal(
        await content.evaluate(element => document.activeElement === element),
        true,
        'The scrolling preview should receive keyboard focus',
      );
      await page.keyboard.press('End');
      if (height === 600) {
        await page.waitForFunction(() => {
          const content = document.querySelector('dialog[open] .dialog__body');
          return content && content.scrollTop + content.clientHeight >= content.scrollHeight - 1;
        });
      }
      await page.keyboard.press('Shift+Tab');
      await assertCloseVisible(`${width} x ${height} after Shift+Tab`);
      await page.keyboard.press('Shift+Tab');
      assert.equal(
        await content.evaluate(element => document.activeElement === element),
        true,
        'Reverse tab should reach the scrolling preview',
      );
      await page.keyboard.press('Tab');
      await assertCloseVisible(`${width} x ${height} after Tab`);
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
    }
  });

  test('AC-1 input and selections made during startup survive hydration', async t => {
    const page = await openPage(t);
    let release;
    const gate = new Promise(resolveGate => {
      release = resolveGate;
    });
    let markHeld;
    const heldRequest = new Promise(resolveHeld => {
      markHeld = resolveHeld;
    });
    let held = false;
    await page.route('**/*', async route => {
      if (route.request().resourceType() === 'script') {
        if (!held) {
          held = true;
          markHeld();
        }
        await gate;
      }
      await route.continue();
    });

    const navigation = page.goto('/', { waitUntil: 'domcontentloaded' });
    const field = addressField(page);
    const formatSelect = page.getByRole('combobox', { name: 'Download format' });
    await field.waitFor();
    await heldRequest;
    await field.fill(VALID_ADDRESS);
    await page.getByRole('radio', { name: /^Editable/ }).check();
    await formatSelect.selectOption('svg');
    assert.equal(await field.inputValue(), VALID_ADDRESS);
    assert.equal(await formatSelect.inputValue(), 'svg');

    release();
    await navigation;
    await page.waitForLoadState('networkidle');
    await page.unroute('**/*');

    await page.getByText('Illustrative preview', { exact: true }).waitFor();
    assert.equal(await field.inputValue(), VALID_ADDRESS);
    assert.equal(await page.getByRole('radio', { name: /^Editable/ }).isChecked(), true);
    assert.equal(await formatSelect.inputValue(), 'svg');
    assert.equal(await page.locator('.qr-meta dd').nth(0).innerText(), 'Website');
    assert.equal(await page.locator('.qr-meta dd').nth(1).innerText(), 'Editable');
    assert.equal(await page.locator('.qr-meta dd').nth(3).innerText(), 'SVG, scalable');
    assert.equal(await downloadButton(page).isDisabled(), true);

    const edited = `${VALID_ADDRESS}x`;
    await field.fill(edited);
    assert.equal(await page.getByRole('radio', { name: /^Editable/ }).isChecked(), true);
    assert.equal(await formatSelect.inputValue(), 'svg');
    assert.equal(await downloadButton(page).isDisabled(), true);

    await page.getByRole('radio', { name: /^Static/ }).check();
    await waitForPreview(page);
    await formatSelect.selectOption('png');
    await waitForPreview(page);
    assert.equal(await field.inputValue(), edited);
  });

  test('AC-5 renderer failure keeps input and retry succeeds', async t => {
    const page = await openPage(t);
    await page.addInitScript(() => {
      const original = XMLSerializer.prototype.serializeToString;
      window.__qrFailSerialize = 1;
      XMLSerializer.prototype.serializeToString = function (value) {
        if (window.__qrFailSerialize > 0) {
          window.__qrFailSerialize -= 1;
          throw new Error('Forced renderer failure');
        }
        return original.call(this, value);
      };
    });
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.addScriptTag({ path: jsQrPath });
    const field = addressField(page);
    const download = downloadButton(page);

    await field.fill(VALID_ADDRESS);
    const alert = page.getByRole('alert').filter({ hasText: 'Preview failed' });
    await alert.waitFor();
    assert.match(await alert.innerText(), /Preview failed/);
    assert.match(await alert.innerText(), /The QR code could not be generated/);
    assert.equal(await field.inputValue(), VALID_ADDRESS);
    assert.equal(await download.isDisabled(), true);
    assert.equal(await page.locator('.qr-preview__code > svg').count(), 0);
    assert.ok(await page.getByText('Preview failed', { exact: true }).first().isVisible());

    await page.getByRole('button', { name: 'Try again' }).click();
    await waitForPreview(page);
    assert.equal(await page.locator('.notice--error').count(), 0);
    assert.equal(await field.inputValue(), VALID_ADDRESS);
    assert.equal(await download.isDisabled(), false);
    const downloaded = await downloadCurrent(page);
    const decoded = await decodeImage(page, downloaded.bytes, 'image/png');
    assert.equal(decoded?.data, VALID_ADDRESS);
  });

  test('AC-5 repeated renderer failure keeps keyboard focus on retry', async t => {
    const page = await openPage(t);
    await page.addInitScript(() => {
      const original = Blob.prototype.text;
      window.__qrFailText = 2;
      Blob.prototype.text = function () {
        if (window.__qrFailText > 0) {
          window.__qrFailText -= 1;
          return new Promise((_, reject) => {
            setTimeout(() => reject(new Error('Forced renderer failure')), 200);
          });
        }
        return original.call(this);
      };
    });
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.addScriptTag({ path: jsQrPath });
    const field = addressField(page);
    const download = downloadButton(page);

    await field.fill(VALID_ADDRESS);
    const alert = page.getByRole('alert').filter({ hasText: 'Preview failed' });
    await alert.waitFor();
    const retry = page.getByRole('button', { name: 'Try again' });
    await field.focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    assert.equal(await retry.evaluate(element => element === document.activeElement), true);

    await page.keyboard.press('Enter');
    await page.getByText('Generating QR code', { exact: true }).waitFor();
    await alert.waitFor();
    assert.equal(await retry.evaluate(element => element === document.activeElement), true);

    await page.keyboard.press('Enter');
    await waitForPreview(page);
    assert.equal(await download.isDisabled(), false);
    const downloaded = await downloadCurrent(page);
    const decoded = await decodeImage(page, downloaded.bytes, 'image/png');
    assert.equal(decoded?.data, VALID_ADDRESS);
  });

  test('AC-5 keyboard download failure restores focus for keyboard retry', async t => {
    const page = await openHome(t);
    const field = addressField(page);
    const download = downloadButton(page);
    await field.fill(VALID_ADDRESS);
    await waitForPreview(page);
    await page.evaluate(() => {
      const original = HTMLCanvasElement.prototype.toBlob;
      window.__qrRestoreToBlob = () => {
        HTMLCanvasElement.prototype.toBlob = original;
      };
      HTMLCanvasElement.prototype.toBlob = function (callback) {
        setTimeout(() => callback(null), 200);
      };
    });

    await download.focus();
    await page.keyboard.press('Enter');
    const alert = page.getByRole('alert').filter({ hasText: 'Download failed' });
    await alert.waitFor();
    await page.waitForFunction(
      () => document.activeElement?.getAttribute('aria-describedby') === 'download-note',
    );
    assert.equal(await download.evaluate(element => element === document.activeElement), true);
    assert.equal(await download.isDisabled(), false);
    assert.equal(await page.locator('.qr-preview__code > svg').count(), 1);

    await page.evaluate(() => window.__qrRestoreToBlob());
    const [retry] = await Promise.all([
      page.waitForEvent('download'),
      page.keyboard.press('Enter'),
    ]);
    assert.equal(retry.suggestedFilename(), 'switchqr.png');
    const decoded = await decodeImage(page, readFileSync(await retry.path()), 'image/png');
    assert.equal(decoded?.data, VALID_ADDRESS);
    assert.equal(await page.locator('.notice--error').count(), 0);
  });

  test('AC-5 export failure keeps input and retry succeeds', async t => {
    const page = await openHome(t);
    const field = addressField(page);
    const download = downloadButton(page);
    let downloads = 0;
    page.on('download', () => {
      downloads += 1;
    });

    await field.fill(VALID_ADDRESS);
    await waitForPreview(page);
    await page.evaluate(() => {
      const create = URL.createObjectURL;
      const revoke = URL.revokeObjectURL;
      const active = new Set();
      URL.createObjectURL = blob => {
        const url = create(blob);
        active.add(url);
        return url;
      };
      URL.revokeObjectURL = url => {
        revoke(url);
        active.delete(url);
      };
      window.activeUrlCount = () => active.size;
      const original = HTMLCanvasElement.prototype.toBlob;
      window.__qrFailBlob = true;
      HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
        if (window.__qrFailBlob) {
          window.__qrFailBlob = false;
          callback(null);
          return;
        }
        original.call(this, callback, type, quality);
      };
    });

    await download.click();
    const alert = page.getByRole('alert').filter({ hasText: 'Download failed' });
    await alert.waitFor();
    assert.match(await alert.innerText(), /Download failed/);
    assert.match(
      await alert.innerText(),
      new RegExp(EXPORT_FAILURE_MESSAGE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
    );
    assert.match(await alert.innerText(), /Your address is still here/);
    assert.equal(await field.inputValue(), VALID_ADDRESS);
    assert.equal(await download.isDisabled(), false);
    assert.equal(downloads, 0);
    assert.equal(await page.locator('.qr-preview__code > svg').count(), 1);
    assert.equal(await page.evaluate(() => window.activeUrlCount()), 0);

    const [secondDownload] = await Promise.all([page.waitForEvent('download'), download.click()]);
    assert.equal(downloads, 1);
    assert.equal(secondDownload.suggestedFilename(), 'switchqr.png');
    assert.equal(await page.locator('.notice--error').count(), 0);
    const bytes = readFileSync(await secondDownload.path());
    await page.waitForFunction(() => window.activeUrlCount() === 0);
    const decoded = await decodeImage(page, bytes, 'image/png');
    assert.equal(decoded?.data, VALID_ADDRESS);
  });
});
