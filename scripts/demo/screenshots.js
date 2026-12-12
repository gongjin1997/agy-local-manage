'use strict';

/**
 * Generates the nine README screenshots in docs/images/ from offline demo data.
 *
 *   node scripts/demo/screenshots.js
 *
 * Playwright is not listed in package.json dependencies. Install it separately,
 * or set PLAYWRIGHT_PATH (and optionally PLAYWRIGHT_CHROMIUM) before running.
 */

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const IMAGES_DIR = path.join(ROOT_DIR, 'docs', 'images');
const SERVER_SCRIPT = path.join(__dirname, 'server.js');
const VIEWPORT = { width: 1440, height: 900 };
const WEBP_QUALITY = 0.8;

function loadPlaywright() {
  const candidates = [];
  if (process.env.PLAYWRIGHT_PATH) candidates.push(process.env.PLAYWRIGHT_PATH);
  candidates.push('playwright');
  for (const target of candidates) {
    try {
      return require(target);
    } catch {}
  }
  return null;
}

function startDemoChild() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SERVER_SCRIPT, '--json', '--port', '0'], {
      cwd: ROOT_DIR,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { child.kill('SIGTERM'); } catch {}
      reject(new Error(`Demo server did not start in time: ${stderr || stdout}`));
    }, 15000);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
      const nl = stdout.indexOf('\n');
      if (nl === -1 || settled) return;
      const line = stdout.slice(0, nl).trim();
      try {
        const info = JSON.parse(line);
        if (info && info.url) {
          settled = true;
          clearTimeout(timer);
          resolve({ child, info });
        }
      } catch {}
    });
    child.stderr.on('data', (chunk) => { stderr += chunk.toString('utf8'); });
    child.on('exit', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(`Demo server exited early (${code}): ${stderr || stdout}`));
    });
  });
}

async function stopDemoChild(child) {
  if (!child || child.exitCode !== null) return;
  const done = new Promise(resolve => child.once('exit', resolve));
  try { child.kill('SIGTERM'); } catch {}
  await Promise.race([done, new Promise(resolve => setTimeout(resolve, 4000))]);
  if (child.exitCode === null) {
    try { child.kill('SIGKILL'); } catch {}
  }
}

/** Encodes a PNG buffer as WebP inside Chromium so no external image tool is required. */
async function pngToWebp(converterPage, pngBuffer, quality = WEBP_QUALITY) {
  const b64 = pngBuffer.toString('base64');
  const out = await converterPage.evaluate(async ({ dataUrl, q }) => {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const encoded = canvas.toDataURL('image/webp', q);
    if (!encoded.startsWith('data:image/webp;base64,')) {
      throw new Error('Browser canvas did not encode WebP output');
    }
    return encoded.slice('data:image/webp;base64,'.length);
  }, { dataUrl: `data:image/png;base64,${b64}`, q: quality });
  return Buffer.from(out, 'base64');
}

async function captureWebp(page, converterPage, name) {
  await page.waitForTimeout(250);
  const png = await page.screenshot({ type: 'png' });
  const webp = await pngToWebp(converterPage, png, WEBP_QUALITY);
  const outPath = path.join(IMAGES_DIR, name);
  fs.writeFileSync(outPath, webp);
  console.log(`Wrote docs/images/${name} (${Math.round(webp.length / 1024)} KB)`);
}

async function main() {
  const playwright = loadPlaywright();
  if (!playwright || !playwright.chromium) {
    console.log('未检测到 Playwright，无法生成截图。');
    console.log('安装方式（不写入 package.json）：npm install --no-save playwright && npx playwright install chromium');
    console.log('如果本机已安装 Playwright，可通过 PLAYWRIGHT_PATH 指定模块路径后再运行。');
    process.exit(0);
  }

  fs.mkdirSync(IMAGES_DIR, { recursive: true });
  const launchOpts = { headless: true };
  if (process.env.PLAYWRIGHT_CHROMIUM) launchOpts.executablePath = process.env.PLAYWRIGHT_CHROMIUM;

  const { child, info } = await startDemoChild();
  const browser = await playwright.chromium.launch(launchOpts);
  const errors = [];

  try {
    const converterPage = await browser.newPage();
    await converterPage.setContent('<!doctype html><html><body></body></html>');

    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 2,
      colorScheme: 'light'
    });
    const page = await context.newPage();
    page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });

    await page.goto(info.url, { waitUntil: 'networkidle' });
    await page.evaluate(() => {
      try { localStorage.setItem('agy-console-theme', 'light'); } catch {}
      document.documentElement.dataset.theme = 'light';
    });

    // 1. home.webp
    await page.waitForSelector('#home-trend svg');
    await page.evaluate(() => { const v = document.querySelector('#view'); if (v) v.scrollTop = 0; });
    await captureWebp(page, converterPage, 'home.webp');

    // 2. accounts.webp
    await page.evaluate(() => { location.hash = '#/accounts'; });
    await page.waitForSelector('.account-row');
    await page.evaluate(() => { const v = document.querySelector('#view'); if (v) v.scrollTop = 0; });
    await captureWebp(page, converterPage, 'accounts.webp');

    // 3. processes.webp
    await page.evaluate(() => { location.hash = '#/processes'; });
    await page.waitForSelector('.proc-card');
    await page.evaluate(() => { const v = document.querySelector('#view'); if (v) v.scrollTop = 0; });
    await captureWebp(page, converterPage, 'processes.webp');

    // 4. session.webp (open the active web session, show commands tab with failed lint output expanded)
    await page.evaluate(() => { location.hash = '#/sessions'; });
    await page.waitForSelector('.session-row');
    await page.locator('.session-row button[data-action="session-open"]').first().click();
    await page.waitForSelector('.dialog.session-dialog .sd-tabs');
    await page.locator('.dialog.session-dialog button[data-action="sd-tab"][data-tab="commands"]').click();
    await page.waitForSelector('.dialog.session-dialog .cmd');
    // Expand the failed lint command output for a richer screenshot
    const failedToggle = page.locator('.dialog.session-dialog .cmd[data-status="failed"] button[data-action="sd-cmd-fold"]');
    if (await failedToggle.count()) await failedToggle.first().click();
    await captureWebp(page, converterPage, 'session.webp');
    await page.locator('.dialog.session-dialog button[data-action="dialog-close"]').click();
    await page.waitForTimeout(150);

    // 5. usage-trend.webp (new: 30d stacked area + speed & TTFT trends)
    await page.evaluate(() => { location.hash = '#/usage/trend/30d'; });
    await page.waitForSelector('#usage-trend svg');
    await page.evaluate(() => { const v = document.querySelector('#view'); if (v) v.scrollTop = 0; });
    await captureWebp(page, converterPage, 'usage-trend.webp');

    // 6. usage-month.webp
    await page.evaluate(() => { location.hash = '#/usage/month'; });
    await page.waitForSelector('#usage-month svg');
    await page.evaluate(() => { const v = document.querySelector('#view'); if (v) v.scrollTop = 0; });
    await captureWebp(page, converterPage, 'usage-month.webp');

    // 7. usage-models.webp (models table + speed comparison)
    await page.evaluate(() => { location.hash = '#/usage/models/30d'; });
    await page.waitForSelector('.model-table');
    await page.evaluate(() => { const v = document.querySelector('#view'); if (v) v.scrollTop = 0; });
    await captureWebp(page, converterPage, 'usage-models.webp');

    // 8. usage-requests.webp (new: full summary + dotPlot with left y-axis median + table)
    await page.evaluate(() => { location.hash = '#/usage/requests/30d'; });
    await page.waitForSelector('.req-table');
    await page.evaluate(() => { const v = document.querySelector('#view'); if (v) v.scrollTop = 0; });
    await captureWebp(page, converterPage, 'usage-requests.webp');

    // 9. settings.webp
    await page.evaluate(() => { location.hash = '#/settings/agy'; });
    await page.waitForSelector('#set-model');
    await page.evaluate(() => { const v = document.querySelector('#view'); if (v) v.scrollTop = 0; });
    await captureWebp(page, converterPage, 'settings.webp');

    if (errors.length) {
      throw new Error(`Console/page errors during screenshot capture:\n${errors.join('\n')}`);
    }
    console.log('All 9 screenshots captured cleanly.');
  } finally {
    await browser.close();
    await stopDemoChild(child);
  }
}

main().catch((err) => {
  console.error(err?.stack || err?.message || err);
  process.exit(1);
});
