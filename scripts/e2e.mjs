// Scripted first-use runs against the built site. Each run acts like a first-time visitor and only uses
// what is on screen (button labels, the proof list, the reader), then checks the result.
//   npm run build && npx vite preview --port 4310 &
//   CHROME_PATH=... node scripts/e2e.mjs [url] [outdir]
import { chromium } from 'playwright-core';
import { PDFDocument } from 'pdf-lib';
import { mkdirSync, writeFileSync } from 'node:fs';

const [url = 'http://localhost:4310/', out = 'test-results/e2e'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-mock-keychain', '--password-store=basic'] });
const results = [];
const check = (run, name, ok, detail = '') => {
  results.push({ run, name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${run}: ${name}${detail ? `  (${detail})` : ''}`);
};

async function open(vp = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport: vp, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url);
  await page.waitForTimeout(400);
  return { ctx, page, errors };
}

async function foldAndWait(page) {
  await page.getByRole('button', { name: 'Fold it' }).click();
  await page.locator('#reading.landed').waitFor({ timeout: 20000 });
}

/** Make simple PNG pages in the browser: a label on a coloured page, optionally full-bleed. */
async function makePages(page, labels, { bleed = false } = {}) {
  const data = await page.evaluate(
    ({ labels, bleed }) =>
      labels.map((l, i) => {
        const c = document.createElement('canvas');
        c.width = 707;
        c.height = 1000;
        const g = c.getContext('2d');
        g.fillStyle = bleed ? `hsl(${(i * 47) % 360} 60% 35%)` : '#fff';
        g.fillRect(0, 0, c.width, c.height);
        g.fillStyle = bleed ? '#fff' : '#222';
        g.font = 'bold 90px sans-serif';
        g.textAlign = 'center';
        g.fillText(l, 353, 520);
        return c.toDataURL('image/png').split(',')[1];
      }),
    { labels, bleed },
  );
  return data.map((b64, i) => ({ name: `${String(i + 1).padStart(2, '0')}-${labels[i].replace(/\s+/g, '-')}.png`, mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') }));
}

/* Run 1: a first-time visitor folds the sample mini zine, reads it, downloads the PDF. */
{
  const run = 'sample mini zine';
  const { ctx, page, errors } = await open();
  let clicks = 0;
  await foldAndWait(page);
  clicks++;
  const verdict = await page.locator('#verdict').innerText();
  check(run, 'proof says all pages in order', /All 8 pages in order/.test(verdict), verdict);
  await page.getByRole('button', { name: 'Read it' }).click();
  clicks++;
  let spreads = 1;
  while (await page.getByRole('button', { name: 'Next spread' }).isEnabled()) {
    await page.getByRole('button', { name: 'Next spread' }).click();
    clicks++;
    spreads++;
  }
  check(run, 'reader has 5 spreads (cover, 3 inside, back)', spreads === 5, `${spreads}`);
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download print PDF' }).click();
  clicks++;
  const file = await dl;
  const path = `${out}/${file.suggestedFilename()}`;
  await file.saveAs(path);
  const pdf = await PDFDocument.load(await (await import('node:fs/promises')).readFile(path));
  const { width: w, height: h } = pdf.getPage(0).getSize();
  check(run, 'PDF is one A4 landscape page', pdf.getPageCount() === 1 && Math.abs(w - 841.89) < 1 && Math.abs(h - 595.28) < 1, `${pdf.getPageCount()} page(s), ${w.toFixed(1)} x ${h.toFixed(1)} pt`);
  check(run, 'from opening to PDF in 4 clicks or fewer (excluding page turns)', clicks - (spreads - 1) <= 4, `${clicks - (spreads - 1)} clicks`);
  // drag the fold slider back from the end, the way a person would
  await page.getByRole('button', { name: 'Paper' }).click();
  const bar = await page.getByRole('slider', { name: 'Fold progress' }).boundingBox();
  const atStep = (k) => bar.x + 9 + ((bar.width - 18) * k) / 7;
  await page.mouse.move(atStep(7), bar.y + bar.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(atStep(7 - (4.5 * i) / 12), bar.y + bar.height / 2);
  await page.mouse.up();
  const stepNow = await page.locator('#step-now').innerText();
  check(run, 'dragging the fold slider back unfolds the paper', /Step 3 of 7/.test(stepNow), stepNow.split('\n')[0]);
  check(run, 'no console errors', errors.length === 0, errors.join(' | '));
  await page.screenshot({ path: `${out}/run1.png` });
  await ctx.close();
}

/* Run 2: a student society with 10 pages of their own, the last one being the back cover. */
{
  const run = '10-page booklet with a back cover';
  const { ctx, page, errors } = await open();
  const labels = ['COVER', ...Array.from({ length: 8 }, (_, i) => `PAGE ${i + 2}`), 'BACK COVER'];
  await page.locator('#file').setInputFiles(await makePages(page, labels));
  await page.waitForTimeout(300);
  const fmt = await page.locator('#format [aria-checked=true]').getAttribute('data-v');
  check(run, 'switches to Booklet for more than 8 pages', fmt === 'booklet', fmt);
  await foldAndWait(page);
  const rows = await page.locator('#reading li .desc b').allInnerTexts();
  check(run, 'proof lists 12 pages (10 + 2 blank)', rows.length === 12, `${rows.length}`);
  check(run, 'their back cover is the back of the booklet', /BACK-COVER/i.test(rows[rows.length - 1]), `last page is "${rows[rows.length - 1]}", back cover is at position ${rows.findIndex((r) => /BACK-COVER/i.test(r)) + 1}`);
  check(run, 'no blank page right after the cover', !/blank/.test(rows[1]), rows[1]);
  check(run, 'no console errors', errors.length === 0, errors.join(' | '));
  await page.screenshot({ path: `${out}/run2.png` });
  await page.getByRole('button', { name: 'Read it' }).click();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Next spread' }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/run2-reader-end.png` });
  await ctx.close();
}

/* Run 3: a printer that flips on the long edge, and the "what if" check. */
{
  const run = 'long-edge printer';
  const { ctx, page } = await open();
  await page.locator('#format [data-v=booklet]').click();
  await page.locator('#flip [data-v=long]').click();
  await foldAndWait(page);
  const ok = await page.locator('#verdict').innerText();
  check(run, 'PDF prepared for long edge folds correctly', /All 12 pages in order/.test(ok), ok);
  await page.getByText('What if it flips the other way?').click();
  await page.locator('#reading.landed').waitFor({ timeout: 20000 });
  await page.waitForTimeout(400);
  const bad = await page.locator('#verdict').innerText();
  check(run, 'the other flip is flagged as wrong', /would come out wrong/.test(bad), bad);
  await page.screenshot({ path: `${out}/run3.png` });
  await ctx.close();
}

/* Run 4: full-bleed artwork. What the preview shows should be what prints. */
{
  const run = 'full-bleed pages';
  const { ctx, page } = await open();
  await page.locator('#file').setInputFiles(await makePages(page, ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT'], { bleed: true }));
  await page.waitForTimeout(300);
  // the PDF's placement of page 1 (bottom-right cell on the sheet) vs the preview's image box on that panel
  const preview = await page.evaluate(() => {
    const panel = document.querySelector('[data-panel="s0r1c3"] .face.front');
    const img = panel.querySelector('img');
    const a = panel.getBoundingClientRect();
    const b = img.getBoundingClientRect();
    // fraction of the panel width the artwork may use on the paper edge side
    const nw = img.naturalWidth,
      nh = img.naturalHeight;
    const s = Math.min(b.width / nw, b.height / nh);
    const drawnW = nw * s;
    const right = (b.left + (b.width + drawnW) / 2 - a.left) / a.width;
    return { right };
  });
  // in the PDF, page 1 sits in the bottom-right cell with a 5 mm safe margin on the paper edge
  const cellW = 297 / 4;
  const pdfRight = (cellW - 5) / cellW;
  check(run, 'preview keeps art inside the printable area like the PDF does', Math.abs(preview.right - pdfRight) < 0.01, `preview art reaches ${(preview.right * 100).toFixed(1)}% of the panel, PDF ${(pdfRight * 100).toFixed(1)}%`);
  await page.screenshot({ path: `${out}/run4.png` });
  await ctx.close();
}

/* Run 5: phone width. */
{
  const run = 'phone 375px';
  const { ctx, page, errors } = await open({ width: 375, height: 812 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(run, 'no sideways scrolling', overflow <= 0, `${overflow}px`);
  const fold = await page.getByRole('button', { name: 'Fold it' }).boundingBox();
  check(run, '"Fold it" is on the first screen', fold && fold.y + fold.height <= 812, fold ? `bottom at ${Math.round(fold.y + fold.height)}px` : 'missing');
  await foldAndWait(page);
  check(run, 'no console errors', errors.length === 0, errors.join(' | '));
  await page.screenshot({ path: `${out}/run5.png`, fullPage: true });
  await ctx.close();
}

/* Run 6: reorder and remove pages in the strip. */
{
  const run = 'reorder and remove';
  const { ctx, page, errors } = await open();
  const names = () => page.locator('#strip .name').allInnerTexts();
  const before = await names();
  await page.locator('#strip li').nth(2).dragTo(page.locator('#strip li').nth(1));
  await page.waitForTimeout(200);
  const moved = await names();
  check(run, 'dragging page 3 onto page 2 swaps their order', moved[1] === before[2] && moved[2] === before[1], moved.slice(0, 4).join(', '));
  await page.locator('#strip li').nth(1).hover();
  await page.locator('#strip li').nth(1).locator('.x').click();
  await page.waitForTimeout(200);
  const after = await names();
  check(run, 'removing a page leaves 7 and adds a blank inside the back cover', after.length === 7 && /7 \+ 1 blank/.test(await page.locator('#page-count').innerText()), `${after.length} pages, count "${await page.locator('#page-count').innerText()}"`);
  await foldAndWait(page);
  const verdict = await page.locator('#verdict').innerText();
  check(run, '7 pages still fold correctly', /All 8 pages in order/.test(verdict), verdict);
  check(run, 'no console errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

await browser.close();
writeFileSync(`${out}/results.json`, JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
