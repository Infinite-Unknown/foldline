// Screenshots of the running build: node scripts/shots.mjs <url> <outdir>
import { chromium } from 'playwright-core';
const [url = 'http://127.0.0.1:4310/', out = 'assets/tmp', format = 'mini'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-mock-keychain', '--password-store=basic'] });
const errors = [];
for (const [name, vp] of [['desk', { width: 1440, height: 900 }], ['phone', { width: 375, height: 812 }]]) {
  const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 1 });
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url);
  await page.waitForTimeout(600);
  if (format !== 'mini') await page.click(`#format [data-v=${format}]`);
  await page.screenshot({ path: `${out}/${name}-0-flat.png`, fullPage: name === 'phone' });
  if (name === 'desk') {
    for (const p of (format === 'mini' ? [0.5, 1.5, 2.6, 3.5, 4.5, 5.5, 6.5] : [0.5, 1.3, 1.6, 1.9])) {
      await page.evaluate((p) => window.foldline.setProgress(p), p);
      await page.screenshot({ path: `${out}/${name}-p${p}.png` });
    }
  }
  await page.evaluate(() => window.foldline.setProgress(window.foldline.stage.steps));
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/${name}-1-folded.png`, fullPage: name === 'phone' });
  await page.evaluate(() => window.foldline.setView('read'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${name}-2-read.png` });
  await page.close();
}
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console errors');
await browser.close();
