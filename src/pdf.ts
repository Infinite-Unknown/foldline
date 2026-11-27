/**
 * Print-ready PDF: one PDF page per sheet side, pages placed and turned exactly as the imposition says.
 */
import { PDFDocument, degrees, rgb, type PDFImage, type PDFPage } from 'pdf-lib';
import { PAPER, type PrintJob } from './fold/impose';

const MM = 72 / 25.4;
/** Printers cannot print right to the edge of the paper. Keep artwork this far in from the sheet edge. */
export const SAFE_MM = 5;

export interface Placement {
  side: number;
  page: number;
  pad: boolean;
  rot: number;
  /** cell and content box, mm, origin bottom-left of the sheet */
  cell: { x: number; y: number; w: number; h: number };
  box: { x: number; y: number; w: number; h: number };
}

/** Space kept clear around the art in a cell, mm: sheet edges get the safe margin, folds a little air. */
export const FOLD_AIR_MM = 1.5;
export function cellInsets(cols: number, rows: number, r: number, c: number) {
  return {
    l: c === 0 ? SAFE_MM : FOLD_AIR_MM,
    r: c === cols - 1 ? SAFE_MM : FOLD_AIR_MM,
    t: r === 0 ? SAFE_MM : FOLD_AIR_MM,
    b: r === rows - 1 ? SAFE_MM : FOLD_AIR_MM,
  };
}

/** Where every page lands on every PDF page. The PDF is drawn from this list and nothing else. */
export function placements(job: PrintJob): Placement[] {
  const { w: W, h: H } = PAPER[job.paper];
  const cw = W / job.cols;
  const ch = H / job.rows;
  const out: Placement[] = [];
  job.sides.forEach((side, si) => {
    side.slots.forEach((row, r) =>
      row.forEach((s, c) => {
        if (s.page === null) return;
        const cell = { x: c * cw, y: H - (r + 1) * ch, w: cw, h: ch };
        // keep clear of the unprintable edge; a little air at folds
        const { l, r: rr, b, t } = cellInsets(job.cols, job.rows, r, c);
        out.push({ side: si, page: s.page, pad: !!s.pad, rot: s.rot, cell, box: { x: cell.x + l, y: cell.y + b, w: cw - l - rr, h: ch - b - t } });
      }),
    );
  });
  return out;
}

export interface PageImage {
  bytes: Uint8Array;
  type: 'png' | 'jpg';
  width: number;
  height: number;
}

function drawMarks(pg: PDFPage, job: PrintJob) {
  const { w: W, h: H } = PAPER[job.paper];
  const ink = rgb(0.45, 0.42, 0.38);
  const tick = (x1: number, y1: number, x2: number, y2: number, dash?: number[]) =>
    pg.drawLine({ start: { x: x1 * MM, y: y1 * MM }, end: { x: x2 * MM, y: y2 * MM }, thickness: 0.4, color: ink, dashArray: dash });
  for (let c = 1; c < job.cols; c++) {
    const x = (W / job.cols) * c;
    tick(x, 0.5, x, 3.5);
    tick(x, H - 3.5, x, H - 0.5);
  }
  for (let r = 1; r < job.rows; r++) {
    const y = (H / job.rows) * r;
    tick(0.5, y, 3.5, y);
    tick(W - 3.5, y, W - 0.5, y);
  }
  if (job.format === 'mini') {
    // the one cut: between the two middle fold lines, along the long crease
    const y = H / 2;
    tick(W / 4, y, (W * 3) / 4, y, [2 * MM, 1.5 * MM]);
  }
}

export async function buildPdf(job: PrintJob, imageFor: (page: number) => Promise<PageImage | null>, marks = true): Promise<Uint8Array> {
  const { w: W, h: H } = PAPER[job.paper];
  const doc = await PDFDocument.create();
  doc.setTitle('Foldline print file');
  doc.setCreator('Foldline');
  const cache = new Map<number, PDFImage | null>();
  const pages = job.sides.map(() => doc.addPage([W * MM, H * MM]));
  for (const pl of placements(job)) {
    const pg = pages[pl.side];
    if (pl.pad) continue;
    if (!cache.has(pl.page)) {
      const im = await imageFor(pl.page);
      cache.set(pl.page, im ? (im.type === 'png' ? await doc.embedPng(im.bytes) : await doc.embedJpg(im.bytes)) : null);
    }
    const img = cache.get(pl.page);
    if (!img) continue;
    // contain inside the box (page images are upright portrait pages; rotation 0 or 180)
    const sc = Math.min(pl.box.w / img.width, pl.box.h / img.height);
    const w = img.width * sc;
    const h = img.height * sc;
    const x = pl.box.x + (pl.box.w - w) / 2;
    const y = pl.box.y + (pl.box.h - h) / 2;
    if (pl.rot === 180) pg.drawImage(img, { x: (x + w) * MM, y: (y + h) * MM, width: w * MM, height: h * MM, rotate: degrees(180) });
    else pg.drawImage(img, { x: x * MM, y: y * MM, width: w * MM, height: h * MM });
  }
  if (marks) for (const pg of pages) drawMarks(pg, job);
  return doc.save();
}
