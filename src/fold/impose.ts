/**
 * Imposition: which page goes where on the printed sheet. This is the layout the PDF is made from.
 * It is checked by folding it in the simulator (sim.ts), which knows nothing about these tables.
 */
import type { Rot } from './sim';

export type Format = 'mini' | 'booklet';
export type Flip = 'short' | 'long';
export type PaperSize = 'a4' | 'letter';

export const PAPER: Record<PaperSize, { w: number; h: number; label: string }> = {
  // landscape sheets, mm
  a4: { w: 297, h: 210, label: 'A4' },
  letter: { w: 279.4, h: 215.9, label: 'US Letter' },
};

export interface Slot {
  /** 1-based page number in the finished booklet, null = leave empty */
  page: number | null;
  rot: Rot;
  pad?: boolean;
}

/** One side of one sheet as it appears on a PDF page: rows of slots, top row first, left to right. */
export interface Side {
  sheet: number;
  face: 'front' | 'back';
  slots: Slot[][];
}

export interface PrintJob {
  format: Format;
  paper: PaperSize;
  /** The flip edge the PDF is prepared for (duplex formats only). */
  flip: Flip;
  duplex: boolean;
  cols: number;
  rows: number;
  sheets: number;
  /** PDF pages in print order. */
  sides: Side[];
  /** Pages in the finished booklet. */
  pageCount: number;
  /** Booklet page number for each source page the user supplied (index = source order). */
  placed: number[];
  /** Booklet page numbers that are added blank pages. */
  pads: number[];
}

/**
 * Where added blank pages go when the page count does not fill the sheets. The last page the maker
 * supplies is their back cover, so it stays on the back; blanks go just before it (inside the back
 * cover). With one or two pages there is no back cover to protect and blanks go at the end.
 */
export function padLayout(sourcePages: number, total: number): { placed: number[]; pads: number[] } {
  const missing = total - sourcePages;
  if (missing <= 0 || sourcePages < 3) {
    return { placed: Array.from({ length: sourcePages }, (_, i) => i + 1), pads: Array.from({ length: Math.max(0, missing) }, (_, i) => sourcePages + i + 1) };
  }
  const placed = Array.from({ length: sourcePages - 1 }, (_, i) => i + 1);
  placed.push(total);
  const pads = Array.from({ length: missing }, (_, i) => sourcePages + i);
  return { placed, pads };
}

/**
 * One-sheet 8-page mini zine: one cut, no staples. Single-sided.
 * Top row prints upside down so it reads the right way up after the fold.
 */
export function imposeMini(paper: PaperSize, sourcePages: number): PrintJob {
  if (sourcePages > 8) throw new Error('A mini zine holds 8 pages');
  const top: Slot[] = [5, 4, 3, 2].map((page) => ({ page, rot: 180 as Rot }));
  const bottom: Slot[] = [6, 7, 8, 1].map((page) => ({ page, rot: 0 as Rot }));
  const { placed, pads } = padLayout(sourcePages, 8);
  for (const s of [...top, ...bottom]) if (s.page && pads.includes(s.page)) s.pad = true;
  return {
    format: 'mini',
    paper,
    flip: 'short',
    duplex: false,
    cols: 4,
    rows: 2,
    sheets: 1,
    sides: [{ sheet: 0, face: 'front', slots: [top, bottom] }],
    pageCount: 8,
    placed,
    pads,
  };
}

/**
 * Saddle-stitch booklet: sheets printed on both sides, stacked, folded in half and stapled on the fold.
 * Page count rounds up to a multiple of 4; added pages are blank.
 */
export function imposeBooklet(paper: PaperSize, sourcePages: number, flip: Flip): PrintJob {
  if (sourcePages < 1) throw new Error('No pages');
  const N = Math.max(4, Math.ceil(sourcePages / 4) * 4);
  const sheets = N / 4;
  const { placed, pads } = padLayout(sourcePages, N);
  const slot = (page: number, rot: Rot = 0): Slot => ({ page, rot, ...(pads.includes(page) ? { pad: true } : {}) });
  const sides: Side[] = [];
  for (let k = 0; k < sheets; k++) {
    sides.push({ sheet: k, face: 'front', slots: [[slot(N - 2 * k), slot(2 * k + 1)]] });
    let back: Slot[] = [slot(2 * k + 2), slot(N - 2 * k - 1)];
    if (flip === 'long') {
      // the printer turns the paper over top-to-bottom: print the back upside down to compensate
      back = [slot(N - 2 * k - 1, 180), slot(2 * k + 2, 180)];
    }
    sides.push({ sheet: k, face: 'back', slots: [back] });
  }
  return {
    format: 'booklet',
    paper,
    flip,
    duplex: true,
    cols: 2,
    rows: 1,
    sheets,
    sides,
    pageCount: N,
    placed,
    pads,
  };
}

export function impose(format: Format, paper: PaperSize, sourcePages: number, flip: Flip): PrintJob {
  return format === 'mini' ? imposeMini(paper, sourcePages) : imposeBooklet(paper, sourcePages, flip);
}
