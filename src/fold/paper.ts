/**
 * The physical side: what a printer puts on paper from a PDF, and how a person folds that paper.
 * Nothing here reads the imposition tables' intent; it only moves ink and paper.
 */
import type { Flip, PrintJob, Slot } from './impose';
import { PAPER } from './impose';
import { rotateAbout, translate, type Mat } from './math';
import type { Face, FoldPlan, FoldStep, Hinge, Panel, Paper, Rot } from './sim';
import { Simulation, readBooklet, type Reading } from './sim';

const face = (s: Slot | undefined, extra = 0): Face =>
  s && s.page !== null ? { page: s.page, rot: (((s.rot + extra) % 360) as Rot), ...(s.pad ? { pad: true } : {}) } : { page: null, rot: 0 };

/**
 * Print a job on a printer that turns duplex paper over on `printerFlip`.
 * Sheets are landscape. The back face is recorded as seen after turning the sheet over about its
 * vertical axis, which is how a booklet page turns.
 */
export function print(job: PrintJob, printerFlip: Flip): Paper {
  const { w: W, h: H } = PAPER[job.paper];
  const { cols, rows } = job;
  const pw = W / cols;
  const ph = H / rows;
  const panels: Panel[] = [];
  const hinges: Hinge[] = [];
  const start: Record<string, Mat> = {};
  for (let k = 0; k < job.sheets; k++) {
    const front = job.sides.find((s) => s.sheet === k && s.face === 'front');
    const back = job.sides.find((s) => s.sheet === k && s.face === 'back');
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const id = `s${k}r${r}c${c}`;
        // PDF row 0 is the top of the page; sheet y grows upwards
        const y1 = H - r * ph;
        let backFace: Face = { page: null, rot: 0 };
        if (back && job.duplex) {
          if (printerFlip === 'short') {
            // turned over left-to-right: the back reads upright, mirrored across the sheet
            backFace = face(back.slots[r][cols - 1 - c]);
          } else {
            // turned over top-to-bottom: seen the booklet way, the back is upside down
            backFace = face(back.slots[rows - 1 - r][c], 180);
          }
        }
        panels.push({ id, sheet: k, x0: c * pw, x1: (c + 1) * pw, y0: y1 - ph, y1, front: face(front?.slots[r][c]), back: backFace });
        // printed sheets lie side by side, four to a row, until the fold guide stacks them
        start[id] = translate((k % 4) * (W + GAP), -Math.floor(k / 4) * (H + GAP), -k * 1e-12);
        if (c > 0) hinges.push({ id: `s${k}v${r}-${c - 1}`, a: `s${k}r${r}c${c - 1}`, b: id, p: [c * pw, y1 - ph], q: [c * pw, y1] });
        if (r > 0) hinges.push({ id: `s${k}h${c}`, a: `s${k}r${r - 1}c${c}`, b: id, p: [c * pw, y1], q: [(c + 1) * pw, y1] });
      }
    }
  }
  return { panels, hinges, start };
}

const GAP = 18;
const Y: [number, number, number] = [0, 1, 0];
const X: [number, number, number] = [1, 0, 0];

function group(ids: string[], m: Mat): Record<string, Mat> {
  return Object.fromEntries(ids.map((id) => [id, m]));
}

/** The classic one-sheet, one-cut mini zine fold. */
export function miniZinePlan(paper: Paper): FoldStep[] {
  const r0 = ['s0r0c0', 's0r0c1', 's0r0c2', 's0r0c3'];
  const all = paper.panels.map((p) => p.id);
  return [
    {
      id: 'fold-long',
      say: 'Fold the sheet in half lengthways, printed side out: the top half goes behind.',
      move: (t, ctx) => {
        const h = ctx.hinge('s0h0');
        return group(r0, rotateAbout(h.p, X, -Math.PI * t));
      },
    },
    {
      id: 'cut',
      say: 'Cut along the long crease between the two middle fold lines (half its length). Keep the ends joined.',
      cut: ['s0h1', 's0h2'],
      move: () => ({}),
    },
    {
      id: 'push',
      say: 'Hold both ends and push them together. The cut opens into a diamond, then a cross.',
      move: (t, ctx) => {
        const th = (Math.PI / 2) * t;
        const P = ctx.hinge('s0v1-0').p;
        const M = ctx.hinge('s0v1-1').p;
        const Q = ctx.hinge('s0v1-2').p;
        const front1 = rotateAbout(P, Y, -th);
        const front2 = rotateAbout(P, Y, -th);
        const f2 = mulAll(front2, rotateAbout(M, Y, 2 * th));
        const wing = mulAll(f2, rotateAbout(Q, Y, -th));
        const back1 = rotateAbout(P, Y, th);
        const b2 = mulAll(back1, rotateAbout(M, Y, -2 * th));
        return {
          s0r1c1: front1,
          s0r1c2: f2,
          s0r0c1: back1,
          s0r0c2: b2,
          s0r1c3: wing,
          s0r0c3: wing,
        };
      },
    },
    {
      id: 'flatten-back',
      say: 'Lay the back half of the cross flat, under the left-hand pages.',
      move: (t, ctx) => group(['s0r0c1', 's0r0c2'], rotateAbout(ctx.hinge('s0v0-0').p, Y, (Math.PI / 2) * t)),
    },
    {
      id: 'wrap',
      say: 'Swing the right-hand end round underneath to the left, so it becomes the cover.',
      move: (t, ctx) => group(['s0r1c3', 's0r0c3'], rotateAbout(ctx.hinge('s0v1-2').p, Y, Math.PI * t)),
    },
    {
      id: 'close',
      say: 'Fold the front half of the cross down on top. The booklet is closed.',
      move: (t, ctx) => group(['s0r1c1', 's0r1c2'], rotateAbout(ctx.hinge('s0v1-0').p, Y, -(Math.PI / 2) * t)),
    },
    {
      id: 'turn',
      say: 'Turn it over: the cover faces you, the spine is on the left.',
      move: (t, ctx) => {
        const P = ctx.hinge('s0v1-0').p;
        const W = paper.panels.find((p) => p.id === 's0r1c0')!;
        const cx = (W.x0 + W.x1) / 2;
        return group(all, rotateAbout([cx, P[1], 0], Y, Math.PI * t));
      },
    },
  ];
}

/** Stack the sheets in order and fold the stack in half. */
export function bookletPlan(paper: Paper, sheets: number): FoldStep[] {
  const left = paper.panels.filter((p) => p.id.endsWith('c0')).map((p) => p.id);
  const W = Math.max(...paper.panels.map((p) => p.x1));
  const H = Math.max(...paper.panels.map((p) => p.y1));
  return [
    {
      id: 'stack',
      // slide every sheet onto sheet 1
      move: (t) =>
        Object.fromEntries(
          paper.panels.map((p) => {
            const k = p.sheet;
            return [p.id, translate(-(k % 4) * (W + GAP) * t, Math.floor(k / 4) * (H + GAP) * t, 0)];
          }),
        ),
      say:
        sheets > 1
          ? `Stack the ${sheets} printed sheets in print order, sheet 1 on top, each with its first-printed side facing up.`
          : 'Lay the printed sheet down with its first-printed side facing up.',
    },
    {
      id: 'fold',
      say: 'Fold the stack in half: the left half goes underneath. Staple on the fold.',
      move: (t, ctx) => group(left, rotateAbout(ctx.hinge('s0v0-0').p, Y, -Math.PI * t)),
    },
  ];
}

function mulAll(a: Mat, b: Mat): Mat {
  // a ∘ b
  const o = new Array(12) as Mat;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c];
    o[r * 4 + 3] = a[r * 4] * b[3] + a[r * 4 + 1] * b[7] + a[r * 4 + 2] * b[11] + a[r * 4 + 3];
  }
  return o;
}

export function planFor(job: PrintJob, printerFlip: Flip): FoldPlan {
  const paper = print(job, printerFlip);
  const steps = job.format === 'mini' ? miniZinePlan(paper) : bookletPlan(paper, job.sheets);
  return { paper, steps };
}

/** Print, fold and read. */
export function proof(job: PrintJob, printerFlip: Flip = job.flip): { sim: Simulation; reading: Reading } {
  const sim = new Simulation(planFor(job, printerFlip));
  return { sim, reading: readBooklet(sim, job.pageCount) };
}
