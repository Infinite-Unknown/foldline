// README hero: the sample zine part-way through its fold, at 2x.
import { chromium } from 'playwright-core';
const [url = 'http://localhost:4310/'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-mock-keychain', '--password-store=basic'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await p.goto(url);
await p.waitForTimeout(1200); // let the first-load entrance finish
await p.evaluate(() => window.foldline.setProgress(2.72));
await p.waitForTimeout(300);
await p.screenshot({ path: 'assets/hero.png' });
await b.close();
