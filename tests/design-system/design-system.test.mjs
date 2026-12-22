/* global document, getComputedStyle */
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { chromium } from 'playwright';

const outputDirectory = resolve('apps/web/out');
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

function channel(value) {
  const normalized = value / 255;
  return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
}

function luminance(hex) {
  const channels = [1, 3, 5].map(index => Number.parseInt(hex.slice(index, index + 2), 16));
  return (
    0.2126 * channel(channels[0]) + 0.7152 * channel(channels[1]) + 0.0722 * channel(channels[2])
  );
}

function contrast(first, second) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function normalizeHex(value) {
  const hex = value.toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(hex)) {
    return `#${[...hex.slice(1)].map(character => character + character).join('')}`;
  }
  return hex;
}

describe('design system browser checks', () => {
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

  async function openPage(t, options) {
    const page = await browser.newPage({ baseURL, ...options });
    await page.bringToFront();
    t.after(() => page.close());
    return page;
  }

  test('AC-1 semantic tokens change with the theme and pass contrast in light and dark', async t => {
    const expected = {
      light: {
        '--color-canvas': '#f7f8f6',
        '--color-surface': '#ffffff',
        '--color-accent': '#006b55',
      },
      dark: {
        '--color-canvas': '#14231f',
        '--color-surface': '#1e312a',
        '--color-accent': '#83e0bd',
      },
    };
    for (const colorScheme of ['light', 'dark']) {
      const page = await openPage(t, { colorScheme, viewport: { width: 1440, height: 1000 } });
      await page.goto('/');
      await page.bringToFront();
      const tokens = await page.evaluate(() => {
        const style = getComputedStyle(document.documentElement);
        const names = [
          '--color-canvas',
          '--color-surface',
          '--color-ink',
          '--color-body',
          '--color-muted',
          '--color-accent',
          '--color-on-accent',
          '--color-border',
          '--color-control-border',
          '--color-focus',
          '--color-error',
          '--color-error-surface',
          '--color-warning',
          '--color-warning-surface',
          '--color-success',
          '--color-success-surface',
          '--color-info',
          '--color-info-surface',
        ];
        return Object.fromEntries(names.map(name => [name, style.getPropertyValue(name).trim()]));
      });
      for (const name of Object.keys(tokens)) tokens[name] = normalizeHex(tokens[name]);
      for (const [name, value] of Object.entries(expected[colorScheme])) {
        assert.equal(tokens[name], value, `${colorScheme} ${name}`);
      }
      assert.ok(contrast(tokens['--color-ink'], tokens['--color-canvas']) >= 4.5);
      assert.ok(contrast(tokens['--color-body'], tokens['--color-canvas']) >= 4.5);
      assert.ok(contrast(tokens['--color-muted'], tokens['--color-canvas']) >= 4.5);
      assert.ok(contrast(tokens['--color-on-accent'], tokens['--color-accent']) >= 4.5);
      assert.ok(contrast(tokens['--color-control-border'], tokens['--color-surface']) >= 3);
      assert.ok(contrast(tokens['--color-focus'], tokens['--color-surface']) >= 3);
      for (const tone of ['error', 'warning', 'success', 'info']) {
        assert.ok(
          contrast(tokens[`--color-${tone}`], tokens[`--color-${tone}-surface`]) >= 4.5,
          `${colorScheme} ${tone} notice contrast`,
        );
      }
      const backgrounds = await page.evaluate(() => ({
        body: getComputedStyle(document.body).backgroundColor,
        panel: getComputedStyle(document.querySelector('.panel')).backgroundColor,
      }));
      assert.equal(
        backgrounds.body,
        colorScheme === 'light' ? 'rgb(247, 248, 246)' : 'rgb(20, 35, 31)',
      );
      assert.equal(
        backgrounds.panel,
        colorScheme === 'light' ? 'rgb(255, 255, 255)' : 'rgb(30, 49, 42)',
      );
    }
  });

  for (const colorScheme of ['light', 'dark']) {
    for (const width of [360, 768, 1440]) {
      test(`AC-2, AC-5, AC-6 generator, preview and overflow at ${width}px in ${colorScheme}`, async t => {
        const page = await openPage(t, { colorScheme, viewport: { width, height: 1000 } });
        await page.goto('/');
        await page.bringToFront();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
        assert.ok(
          await page.getByRole('heading', { level: 1, name: 'Create your QR code' }).isVisible(),
        );
        assert.ok(await page.getByText('Enter a website address', { exact: true }).isVisible());
        assert.ok(await page.getByText('No code yet').isVisible());
        const download = page.getByRole('button', { name: 'Download QR' });
        assert.equal(await download.isDisabled(), true);
        assert.equal(await download.getAttribute('aria-describedby'), 'download-note');

        const boxes = await page.evaluate(() =>
          ['.generator__form', '.generator__preview', '.generator__action'].map(selector => {
            const rect = document.querySelector(selector).getBoundingClientRect();
            return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
          }),
        );
        const [form, preview, action] = boxes;
        if (width < 768) {
          assert.ok(form.y < preview.y, 'form stacks above preview');
          assert.ok(preview.y < action.y, 'preview stacks above action');
          assert.ok(Math.abs(form.x - preview.x) < 1);
          assert.ok(Math.abs(preview.x - action.x) < 1);
        } else {
          assert.ok(form.x < preview.x, 'form sits beside preview');
          assert.ok(form.width > preview.width, 'form column is wider');
          assert.ok(preview.y < action.y, 'action sits below preview');
          assert.ok(Math.abs(preview.x - action.x) < 1, 'preview and action share a column');
        }

        const qr = await page.evaluate(() => {
          const style = getComputedStyle(document.querySelector('.qr-preview__canvas'));
          const rect = document.querySelector('.qr-preview__canvas').getBoundingClientRect();
          const root = getComputedStyle(document.documentElement);
          return {
            background: style.backgroundColor,
            color: style.color,
            paddingTop: style.paddingTop,
            module: Number.parseFloat(root.getPropertyValue('--qr-module')),
            width: rect.width,
            height: rect.height,
          };
        });
        assert.equal(qr.background, 'rgb(255, 255, 255)');
        assert.equal(qr.color, 'rgb(20, 35, 31)');
        assert.equal(Number.parseFloat(qr.paddingTop), qr.module * 16 * 4);
        assert.ok(Math.abs(qr.width - qr.height) < 1, 'preview stays square');

        await page.goto('/design-system/');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      });
    }
  }

  test('AC-3 controls expose labels, errors, disabled and loading states and 44px targets', async t => {
    const page = await openPage(t, {
      colorScheme: 'light',
      viewport: { width: 1440, height: 1200 },
    });
    await page.goto('/design-system/');
    await page.bringToFront();
    assert.equal(await page.title(), 'Design system | SwitchQR');

    const destination = page.getByLabel('Website address');
    assert.equal(await destination.inputValue(), 'https://example.com/menu');
    const email = page.getByLabel('Email address');
    assert.equal(await email.getAttribute('aria-invalid'), 'true');
    const describedBy = await email.getAttribute('aria-describedby');
    assert.ok(describedBy);
    const error = page.locator(`#${describedBy}`);
    assert.match(await error.textContent(), /Enter a full email address/);
    assert.equal(await error.getAttribute('role'), 'alert');
    assert.equal(await page.getByLabel('Account name').isDisabled(), true);
    assert.ok(await page.getByLabel('Plan').isVisible());
    const codeType = page.getByRole('group', { name: 'Code type', exact: true });
    await codeType.getByRole('radio', { name: /Editable/ }).waitFor();
    assert.equal(await codeType.getByRole('radio', { name: /Editable/ }).isChecked(), true);

    const loading = page.getByRole('button', { name: /Save changes/ });
    assert.equal(await loading.isDisabled(), true);
    assert.equal(await loading.getAttribute('aria-busy'), 'true');
    assert.ok(await loading.getByRole('status').textContent());
    assert.equal(await page.getByRole('button', { name: 'Disabled action' }).isDisabled(), true);

    const targets = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          'a[href], button, input:not([type="radio"]), select, .radio-option',
        ),
      ]
        .filter(element => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden';
        })
        .map(element => {
          const rect = element.getBoundingClientRect();
          return {
            label: element.textContent?.trim() || element.getAttribute('name') || element.tagName,
            width: rect.width,
            height: rect.height,
          };
        }),
    );
    for (const target of targets) {
      assert.ok(target.height >= 44, `${target.label} height ${target.height}`);
      assert.ok(target.width >= 44, `${target.label} width ${target.width}`);
    }

    await page.keyboard.press('Tab');
    for (let step = 0; step < 12; step++) {
      const focus = await page.evaluate(() => {
        const element = document.activeElement;
        const style = getComputedStyle(element);
        return {
          visible: element.matches(':focus-visible'),
          outline: style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) > 0,
          label: element.getAttribute('name') || element.textContent?.trim(),
        };
      });
      assert.ok(focus.visible, `focus-visible on ${focus.label}`);
      assert.ok(focus.outline, `outline on ${focus.label}`);
      await page.keyboard.press('Tab');
    }
  });

  test('AC-3 fields and code type can be changed with the keyboard', async t => {
    const page = await openPage(t, { viewport: { width: 768, height: 1000 } });
    await page.goto('/design-system/');

    const website = page.getByLabel('Website address');
    await website.fill('https://example.com/print');
    assert.equal(await website.inputValue(), 'https://example.com/print');

    const plan = page.getByLabel('Plan');
    await plan.focus();
    assert.equal(await plan.inputValue(), 'pro');
    await page.keyboard.press('ArrowUp');
    assert.equal(await plan.inputValue(), 'free');

    const codeType = page.getByRole('group', { name: 'Code type', exact: true });
    const editable = codeType.getByRole('radio', { name: /Editable/ });
    await editable.focus();
    await page.keyboard.press('ArrowLeft');
    assert.equal(await codeType.getByRole('radio', { name: /Static/ }).isChecked(), true);
    assert.equal(await editable.isChecked(), false);
  });

  test('AC-3 choice controls expose hint and error descriptions and disabled behavior', async t => {
    const page = await openPage(t, { viewport: { width: 1440, height: 1200 } });
    await page.goto('/design-system/');
    await page.bringToFront();

    const readDescription = async locator => {
      const ids =
        (await locator.getAttribute('aria-describedby'))?.split(/\s+/).filter(Boolean) ?? [];
      const texts = await Promise.all(ids.map(id => page.locator(`#${id}`).textContent()));
      return { ids, text: texts.join(' ') };
    };

    const region = page.getByLabel('Region');
    assert.equal(await region.getAttribute('aria-invalid'), 'true');
    const regionDescription = await readDescription(region);
    assert.equal(regionDescription.ids.length, 2);
    assert.match(regionDescription.text, /Region changes where new codes are stored\./);
    assert.match(regionDescription.text, /Select a region before saving\./);
    assert.equal(await page.locator(`#${regionDescription.ids[1]}`).getAttribute('role'), 'alert');

    const errorGroup = page.getByRole('group', { name: 'Code type with error' });
    assert.equal(await errorGroup.getAttribute('aria-invalid'), 'true');
    const groupDescription = await readDescription(errorGroup);
    assert.equal(groupDescription.ids.length, 2);
    assert.match(groupDescription.text, /You can change this choice before saving\./);
    assert.match(groupDescription.text, /Choose a code type to continue\./);
    assert.equal(await page.locator(`#${groupDescription.ids[1]}`).getAttribute('role'), 'alert');

    const lockedGroup = page.getByRole('group', { name: 'Locked code type' });
    const lockedStatic = lockedGroup.getByRole('radio', { name: /Static/ });
    const lockedEditable = lockedGroup.getByRole('radio', { name: /Editable/ });
    assert.equal(await lockedStatic.isDisabled(), true);
    assert.equal(await lockedEditable.isDisabled(), true);
    assert.equal(await lockedStatic.isChecked(), true);
    await lockedEditable.evaluate(element => element.focus());
    assert.equal(
      await lockedEditable.evaluate(element => document.activeElement === element),
      false,
    );
    await lockedGroup.getByText('Editable', { exact: true }).click({ force: true });
    assert.equal(await lockedStatic.isChecked(), true);
    assert.equal(await lockedEditable.isChecked(), false);
    const lockedLabel = lockedGroup.locator('.radio-option').first();
    const beforeHover = await lockedLabel.evaluate(
      element => getComputedStyle(element).backgroundColor,
    );
    await lockedLabel.hover({ force: true });
    await page.waitForTimeout(250);
    const afterHover = await lockedLabel.evaluate(
      element => getComputedStyle(element).backgroundColor,
    );
    assert.equal(afterHover, beforeHover, 'disabled option keeps its background on hover');
    assert.equal(
      await lockedLabel.evaluate(element => getComputedStyle(element).cursor),
      'not-allowed',
    );
  });

  test('AC-4 status labels pair text and icons; dialog traps focus and restores the trigger', async t => {
    const page = await openPage(t, {
      colorScheme: 'light',
      viewport: { width: 1440, height: 1200 },
    });
    await page.goto('/design-system/');
    await page.bringToFront();

    const badges = await page.locator('.status-badge').evaluateAll(elements =>
      elements.map(element => ({
        text: element.textContent?.trim(),
        icons: element.querySelectorAll('svg').length,
      })),
    );
    assert.ok(badges.length >= 5);
    for (const badge of badges) {
      assert.ok(badge.text, 'status badge carries text');
      assert.equal(badge.icons, 1, `${badge.text} carries one icon`);
    }
    const notices = await page
      .locator('.notice')
      .evaluateAll(elements => elements.map(element => element.querySelectorAll('svg').length));
    assert.ok(notices.length >= 4);
    assert.ok(notices.every(count => count >= 1));

    const trigger = page.getByRole('button', { name: 'Open dialog example' });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Pause this code?' });
    await dialog.waitFor({ state: 'visible' });
    assert.ok(await dialog.getAttribute('aria-describedby'));
    const disabledGroup = dialog.getByRole('group', {
      name: 'Locked code type inside dialog',
    });
    const disabledRadios = disabledGroup.getByRole('radio');
    assert.equal(await disabledRadios.count(), 2);
    for (const radio of await disabledRadios.all()) {
      assert.equal(await radio.isDisabled(), true);
    }
    const enabledGroup = dialog.getByRole('group', {
      name: 'Code type inside dialog',
      exact: true,
    });
    const staticRadio = enabledGroup.getByRole('radio', { name: /Static/ });
    const editableRadio = enabledGroup.getByRole('radio', { name: /Editable/ });
    assert.equal(await staticRadio.isDisabled(), false);
    assert.equal(await editableRadio.isDisabled(), false);
    assert.equal(await staticRadio.isChecked(), false);
    assert.equal(await editableRadio.isChecked(), true);

    await dialog.evaluate(dialogElement => {
      const surface = dialogElement.querySelector('.dialog__surface');
      if (!surface) throw new Error('Missing dialog surface');
      const negative = document.createElement('button');
      negative.type = 'button';
      negative.tabIndex = -1;
      negative.textContent = 'Skip negative tabindex';
      const inert = document.createElement('button');
      inert.type = 'button';
      inert.setAttribute('inert', '');
      inert.textContent = 'Skip inert';
      const hidden = document.createElement('button');
      hidden.type = 'button';
      hidden.style.visibility = 'hidden';
      hidden.textContent = 'Skip hidden';
      surface.prepend(negative, inert, hidden);
    });

    const activeElement = () =>
      page.evaluate(() => {
        const active = document.activeElement;
        if (!active) return { text: null, group: null, inDialog: false, disabled: true };
        const isInput = active.tagName === 'INPUT';
        return {
          text: isInput
            ? (active
                .closest('label')
                ?.querySelector('.radio-option__label')
                ?.textContent?.trim() ?? null)
            : (active.textContent?.trim() ?? null),
          group: active.closest('fieldset')?.querySelector('legend')?.textContent?.trim() ?? null,
          inDialog: Boolean(document.querySelector('dialog')?.contains(active)),
          disabled: Boolean(active.matches(':disabled')),
        };
      });
    const assertDialogFocus = async (expected, group = null) => {
      const focus = await activeElement();
      assert.equal(focus.text, expected);
      assert.equal(focus.group, group);
      assert.equal(focus.inDialog, true, `${expected} stays inside the dialog`);
      assert.equal(focus.disabled, false, `${expected} is not disabled`);
    };
    await assertDialogFocus('Keep active');
    await page.keyboard.press('Shift+Tab');
    await assertDialogFocus('Editable', 'Code type inside dialog');
    await page.keyboard.press('Shift+Tab');
    await assertDialogFocus('Pause code');
    await page.keyboard.press('Shift+Tab');
    await assertDialogFocus('Keep active');
    await page.keyboard.press('Shift+Tab');
    await assertDialogFocus('Editable', 'Code type inside dialog');
    await page.keyboard.press('Tab');
    await assertDialogFocus('Keep active');
    await page.keyboard.press('Tab');
    await assertDialogFocus('Pause code');
    await page.keyboard.press('Tab');
    await assertDialogFocus('Editable', 'Code type inside dialog');

    await page.keyboard.press('ArrowLeft');
    assert.equal(await staticRadio.isChecked(), true);
    assert.equal(await editableRadio.isChecked(), false);
    await assertDialogFocus('Static', 'Code type inside dialog');
    await page.keyboard.press('Tab');
    await assertDialogFocus('Keep active');
    await page.keyboard.press('Tab');
    await assertDialogFocus('Pause code');
    await page.keyboard.press('Tab');
    await assertDialogFocus('Static', 'Code type inside dialog');
    await page.keyboard.press('Shift+Tab');
    await assertDialogFocus('Pause code');
    await page.keyboard.press('Shift+Tab');
    await assertDialogFocus('Keep active');
    await page.keyboard.press('Shift+Tab');
    await assertDialogFocus('Static', 'Code type inside dialog');
    for (let step = 0; step < 4; step++) {
      await page.keyboard.press('Tab');
      const focus = await activeElement();
      assert.ok(focus.inDialog, 'focus stays inside open dialog');
      assert.equal(focus.disabled, false, 'focus skips disabled controls');
      assert.notEqual(focus.group, 'Locked code type inside dialog');
    }
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await page.waitForFunction(
      () => document.activeElement?.textContent?.trim() === 'Open dialog example',
    );

    await page.keyboard.press('Enter');
    await dialog.waitFor({ state: 'visible' });
    await dialog.getByRole('button', { name: 'Keep active' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await page.waitForFunction(
      () => document.activeElement?.textContent?.trim() === 'Open dialog example',
    );
  });

  test('AC-2 Enter in the generator keeps the Static destination local', async t => {
    for (const javaScriptEnabled of [true, false]) {
      const page = await openPage(t, {
        javaScriptEnabled,
        viewport: { width: 1440, height: 1000 },
      });
      const requests = [];
      page.on('request', request => requests.push(request.url()));
      await page.goto('/');
      await page.bringToFront();

      const destination = page.getByLabel('Website address');
      const value = 'https://example.com/private-menu?token=secret';
      await destination.fill(value);
      const requestCount = requests.length;
      await destination.press('Enter');
      await page.waitForTimeout(250);

      assert.equal(page.url(), `${baseURL}/`, `JavaScript ${javaScriptEnabled} keeps the URL`);
      assert.equal(await destination.inputValue(), value);
      const sentAfterEnter = requests.slice(requestCount);
      assert.ok(
        sentAfterEnter.every(url => {
          const parsed = new URL(url);
          return parsed.origin === baseURL && parsed.pathname.startsWith('/_next/static/');
        }),
        `JavaScript ${javaScriptEnabled} sends no destination request, only code assets`,
      );
      assert.ok(
        requests.every(url => !url.includes('private-menu') && !url.includes('secret')),
        `JavaScript ${javaScriptEnabled} keeps the destination out of request URLs`,
      );
    }
  });

  test('AC-4 dialog controls do not submit an enclosing form', async t => {
    const page = await openPage(t, { viewport: { width: 1440, height: 1200 } });
    await page.goto('/design-system/');
    await page.bringToFront();

    await page.evaluate(() => {
      const form = document.querySelector('form');
      if (!form) throw new Error('Missing dialog form');
      form.dataset.submits = '0';
      form.addEventListener('submit', event => {
        event.preventDefault();
        form.dataset.submits = String(Number(form.dataset.submits) + 1);
      });
    });
    const submits = () =>
      page.evaluate(() => Number(document.querySelector('form')?.dataset.submits ?? '0'));
    const trigger = page.getByRole('button', { name: 'Open dialog example' });
    const dialog = page.getByRole('dialog', { name: 'Pause this code?' });
    assert.equal(await trigger.getAttribute('type'), 'button');

    await trigger.click();
    await dialog.waitFor({ state: 'visible' });
    const cancel = dialog.getByRole('button', { name: 'Keep active' });
    const confirm = dialog.getByRole('button', { name: 'Pause code' });
    assert.equal(await cancel.getAttribute('type'), 'button');
    assert.equal(await confirm.getAttribute('type'), 'button');
    await cancel.click();
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await submits(), 0);

    await trigger.click();
    await dialog.waitFor({ state: 'visible' });
    await confirm.click();
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await submits(), 0);
  });

  test('AC-5 reduced motion disables transitions', async t => {
    const normal = await openPage(t, { viewport: { width: 1440, height: 1000 } });
    await normal.goto('/design-system/');
    const normalDuration = await normal
      .locator('.button')
      .first()
      .evaluate(element => getComputedStyle(element).transitionDuration);
    assert.ok(normalDuration.split(',').some(value => Number.parseFloat(value) > 0));

    const reduced = await openPage(t, {
      reducedMotion: 'reduce',
      viewport: { width: 1440, height: 1000 },
    });
    await reduced.goto('/design-system/');
    await reduced.bringToFront();
    const durations = await reduced.evaluate(() =>
      ['.button', '.radio-option', '.spinner'].map(selector => {
        const style = getComputedStyle(document.querySelector(selector));
        return selector === '.spinner' ? style.animationDuration : style.transitionDuration;
      }),
    );
    for (const duration of durations) {
      assert.ok(
        duration.split(',').every(value => Number.parseFloat(value) === 0),
        `reduced motion duration ${duration}`,
      );
    }
  });
});
