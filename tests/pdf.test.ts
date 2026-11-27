import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { impose, PAPER, type Format, type PaperSize } from '../src/fold/impose';
import { buildPdf, placements, SAFE_MM } from '../src/pdf';

describe('print file', () => {
  const cases: [Format, PaperSize, number][] = [
    ['mini', 'a4', 8],
    ['mini', 'letter', 6],
    ['booklet', 'a4', 10],
    ['booklet', 'letter', 32],
  ];
  for (const [format, paper, n] of cases) {
    it(`${format} ${paper} ${n} pages: every page placed once, art clear of the unprintable edge`, () => {
      const job = impose(format, paper, n, 'short');
      const pl = placements(job);
      expect(pl.map((p) => p.page).sort((a, b) => a - b)).toEqual(Array.from({ length: job.pageCount }, (_, i) => i + 1));
      const { w, h } = PAPER[paper];
      for (const p of pl) {
        expect(p.box.x).toBeGreaterThanOrEqual(SAFE_MM - 1e-9);
        expect(p.box.y).toBeGreaterThanOrEqual(SAFE_MM - 1e-9);
        expect(p.box.x + p.box.w).toBeLessThanOrEqual(w - SAFE_MM + 1e-9);
        expect(p.box.y + p.box.h).toBeLessThanOrEqual(h - SAFE_MM + 1e-9);
      }
    });
  }

  it('one PDF page per printed side, sheet-sized', async () => {
    const job = impose('booklet', 'a4', 12, 'short');
    const bytes = await buildPdf(job, async () => null);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(6);
    const { width, height } = doc.getPage(0).getSize();
    expect(Math.round(width)).toBe(842);
    expect(Math.round(height)).toBe(595);
  });
});
