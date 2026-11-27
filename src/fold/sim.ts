/**
 * Paper-fold simulator.
 *
 * It knows paper, not page numbers: rectangles (panels) joined by creases (hinges), and fold steps that
 * rotate groups of panels about creases. It folds the printed sheets the way the fold guide tells a person
 * to, then reads the finished booklet cover to cover. Whatever page numbers the layout put on the faces,
 * the simulator reports what a reader would actually see, in the order they would see it.
 *
 * Checks it makes on every fold:
 *  - no tearing: every crease that was not cut stays joined, at the end of each step and part-way through it;
 *  - the result is flat and every panel sits on the same footprint (a closed booklet);
 *  - creases that join two different leaves lie on the spine, so the booklet can open.
 */
import { IDENTITY, apply, applyDir, dist, mul, rotateAbout, type Mat, type Vec3 } from './math';

export type Rot = 0 | 90 | 180 | 270;

/** What is printed on one face of a panel. `page: null` = unprinted paper. */
export interface Face {
  page: number | null;
  /** Rotation of the printed page, counter-clockwise, as seen looking at this face. */
  rot: Rot;
  /** True for a padding page the layout added (printed as an empty page). */
  pad?: boolean;
}

export interface Panel {
  id: string;
  sheet: number;
  /** Rectangle in sheet coordinates (mm), front face seen from +z. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  front: Face;
  /**
   * The back face, described as seen from behind after turning the sheet over about its vertical
   * axis (the way you turn a booklet page).
   */
  back: Face;
}

export interface Hinge {
  id: string;
  a: string;
  b: string;
  /** End points of the shared edge, in sheet coordinates. */
  p: [number, number];
  q: [number, number];
}

export interface Paper {
  panels: Panel[];
  hinges: Hinge[];
  /** Starting transform per panel (sheet stacking). */
  start?: Record<string, Mat>;
}

export interface StepCtx {
  /** World position of a crease before this step: point and direction. */
  hinge(id: string): { p: Vec3; dir: Vec3 };
  /** Transform of a panel before this step. */
  before(id: string): Mat;
}

export interface FoldStep {
  id: string;
  /** Plain-language instruction, shown in the fold guide. */
  say: string;
  /** Creases cut at the start of this step. */
  cut?: string[];
  /**
   * World-space motion at progress t in [0, 1] for each moving panel (panels not returned stay put).
   * Applied on top of the transforms the previous step ended with.
   */
  move(t: number, ctx: StepCtx): Record<string, Mat>;
}

export interface FoldPlan {
  paper: Paper;
  steps: FoldStep[];
}

const TOL = 1e-6;

function makeCtx(paper: Paper, live: Map<string, Hinge>, before: Map<string, Mat>): StepCtx {
  return {
    before: (id) => {
      const m = before.get(id);
      if (!m) throw new Error(`unknown panel ${id}`);
      return m;
    },
    hinge: (id) => {
      const h = live.get(id) ?? paper.hinges.find((x) => x.id === id);
      if (!h) throw new Error(`unknown crease ${id}`);
      const m = before.get(h.a)!;
      const p = apply(m, [h.p[0], h.p[1], 0]);
      const q = apply(m, [h.q[0], h.q[1], 0]);
      return { p, dir: [q[0] - p[0], q[1] - p[1], q[2] - p[2]] };
    },
  };
}

export class TearError extends Error {
  constructor(
    public step: string,
    public hinge: string,
    public t: number,
  ) {
    super(`step "${step}" tears crease ${hinge} at t=${t.toFixed(2)}`);
  }
}

/** Runs a plan. Holds the transforms at the end of every step. */
export class Simulation {
  readonly ends: Map<string, Mat>[] = [];
  /** Creases still joined at the end of each step. */
  readonly creases: Map<string, Hinge>[] = [];
  constructor(readonly plan: FoldPlan) {
    const { paper } = plan;
    let cur = new Map(paper.panels.map((p) => [p.id, paper.start?.[p.id] ?? IDENTITY] as const));
    let live = new Map(paper.hinges.map((h) => [h.id, h] as const));
    this.ends.push(cur);
    this.creases.push(live);
    for (const step of plan.steps) {
      if (step.cut) {
        live = new Map(live);
        for (const c of step.cut) {
          if (!live.delete(c)) throw new Error(`step "${step.id}" cuts unknown crease ${c}`);
        }
      }
      const ctx = makeCtx(paper, live, cur);
      const at = (t: number) => {
        const mv = step.move(t, ctx);
        const next = new Map(cur);
        for (const [id, m] of Object.entries(mv)) next.set(id, mul(m, cur.get(id)!));
        return next;
      };
      // tear check part-way and at the end
      for (const t of [0.25, 0.5, 0.75, 1]) {
        const s = at(t);
        for (const h of live.values()) {
          const ma = s.get(h.a)!;
          const mb = s.get(h.b)!;
          for (const pt of [h.p, h.q]) {
            const v: Vec3 = [pt[0], pt[1], 0];
            if (dist(apply(ma, v), apply(mb, v)) > TOL * 1000) throw new TearError(step.id, h.id, t);
          }
        }
      }
      cur = at(1);
      this.ends.push(cur);
      this.creases.push(live);
    }
  }

  /** Panel transforms part-way through step `k` (0-based), progress t. */
  at(k: number, t: number): Map<string, Mat> {
    const step = this.plan.steps[k];
    const before = this.ends[k];
    const live = this.creases[k + 1];
    const mv = step.move(t, makeCtx(this.plan.paper, live, before));
    const next = new Map(before);
    for (const [id, m] of Object.entries(mv)) next.set(id, mul(m, before.get(id)!));
    return next;
  }

  /**
   * Stacking order. Every crease is zero-thickness, so fully folded panels share z = 0. To tell which lies
   * on top, run the whole fold again with every step stopped just short of the end, later steps stopped
   * further short than earlier ones. Panels then sit at tiny heights that preserve which way each fold
   * went: what folded over lies above, what folded under lies below.
   */
  stackOrder(upTo = this.plan.steps.length): string[] {
    const { paper } = this.plan;
    const steps = this.plan.steps.slice(0, upTo);
    let cur = new Map(paper.panels.map((p) => [p.id, paper.start?.[p.id] ?? IDENTITY] as const));
    let live = new Map(paper.hinges.map((h) => [h.id, h] as const));
    steps.forEach((step, i) => {
      if (step.cut) {
        live = new Map(live);
        for (const c of step.cut) live.delete(c);
      }
      const eps = 1e-9 * Math.pow(6, i);
      const mv = step.move(1 - eps, makeCtx(paper, live, cur));
      const next = new Map(cur);
      for (const [id, m] of Object.entries(mv)) next.set(id, mul(m, cur.get(id)!));
      cur = next;
    });
    const z = (id: string) => {
      const p = paper.panels.find((x) => x.id === id)!;
      return apply(cur.get(id)!, [(p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2, 0])[2];
    };
    return paper.panels.map((p) => p.id).sort((a, b) => z(b) - z(a));
  }
}

export interface ReadFace {
  panel: string;
  side: 'front' | 'back';
  page: number | null;
  pad: boolean;
  upright: boolean;
  /** Rotation the reader sees, degrees (0 = upright). */
  seen: number;
}

export interface Problem {
  kind: 'not-flat' | 'footprint' | 'spine' | 'order' | 'upside-down' | 'missing' | 'tear';
  message: string;
  page?: number;
}

export interface Reading {
  /** Printed faces in the order a reader meets them, front cover first. */
  pages: ReadFace[];
  problems: Problem[];
  ok: boolean;
  stack: string[];
}

const upVector = (f: Face, side: 'front' | 'back'): Vec3 => {
  const r = (f.rot * Math.PI) / 180;
  // front: content up rotated CCW as seen from the front. back: as seen from behind after a turn about
  // the vertical axis, so x is mirrored in sheet coordinates.
  return side === 'front' ? [-Math.sin(r), Math.cos(r), 0] : [Math.sin(r), Math.cos(r), 0];
};

/**
 * Read the folded booklet cover to cover. The booklet is read with its spine on the left, top towards +y,
 * looking down from +z: the up-facing side of the top panel is the cover, then each panel's down side and
 * the next panel's up side form the following spreads.
 */
export function readBooklet(sim: Simulation, expectedPages: number): Reading {
  const { paper } = sim.plan;
  const end = sim.ends[sim.ends.length - 1];
  const problems: Problem[] = [];
  const byId = new Map(paper.panels.map((p) => [p.id, p] as const));

  // flat + footprint
  let fp: [number, number, number, number] | null = null;
  for (const p of paper.panels) {
    const m = end.get(p.id)!;
    const cs = [
      [p.x0, p.y0],
      [p.x1, p.y0],
      [p.x1, p.y1],
      [p.x0, p.y1],
    ].map(([x, y]) => apply(m, [x, y, 0]));
    if (cs.some((c) => Math.abs(c[2]) > 1e-6)) problems.push({ kind: 'not-flat', message: `panel ${p.id} is not lying flat` });
    const box: [number, number, number, number] = [
      Math.min(...cs.map((c) => c[0])),
      Math.min(...cs.map((c) => c[1])),
      Math.max(...cs.map((c) => c[0])),
      Math.max(...cs.map((c) => c[1])),
    ];
    if (!fp) fp = box;
    else if (box.some((v, i) => Math.abs(v - fp![i]) > 1e-6)) problems.push({ kind: 'footprint', message: `panel ${p.id} sticks out of the booklet` });
  }

  const stack = sim.stackOrder();
  const faces: ReadFace[] = [];
  const sideOf = (id: string, which: 'up' | 'down'): ReadFace => {
    const p = byId.get(id)!;
    const m = end.get(id)!;
    const nz = applyDir(m, [0, 0, 1])[2];
    const frontUp = nz > 0;
    const side: 'front' | 'back' = (which === 'up') === frontUp ? 'front' : 'back';
    const f = p[side];
    const up = applyDir(m, upVector(f, side));
    // the reader sees up-faces from +z; down-faces after turning the leaf about the spine (y axis)
    const sx = which === 'up' ? up[0] : -up[0];
    let seen = Math.round((Math.atan2(-sx, up[1]) * 180) / Math.PI);
    seen = ((seen % 360) + 360) % 360;
    return { panel: id, side, page: f.page, pad: !!f.pad, upright: seen === 0, seen };
  };
  for (const id of stack) {
    faces.push(sideOf(id, 'up'), sideOf(id, 'down'));
  }

  // spine: creases between different leaves must lie on the left edge
  const live = sim.creases[sim.creases.length - 1];
  const pos = new Map(stack.map((id, i) => [id, i] as const));
  for (const h of live.values()) {
    const ia = pos.get(h.a)!;
    const ib = pos.get(h.b)!;
    const [top, bottom] = ia < ib ? [h.a, h.b] : [h.b, h.a];
    const adjacent = Math.abs(ia - ib) === 1;
    const touching = adjacent && sideOf(top, 'down').page === null && sideOf(bottom, 'up').page === null;
    if (touching) continue; // two halves of one leaf, glued back to back
    const ma = end.get(h.a)!;
    const p = apply(ma, [h.p[0], h.p[1], 0]);
    const q = apply(ma, [h.q[0], h.q[1], 0]);
    if (fp && (Math.abs(p[0] - fp[0]) > 1e-6 || Math.abs(q[0] - fp[0]) > 1e-6)) {
      problems.push({ kind: 'spine', message: `crease ${h.id} joins two leaves away from the spine, so the booklet cannot open there` });
    }
  }

  const pages = faces.filter((f) => f.page !== null);
  pages.forEach((f, i) => {
    if (f.page !== i + 1) problems.push({ kind: 'order', page: f.page!, message: `reading position ${i + 1} shows page ${f.page}` });
    if (!f.upright) problems.push({ kind: 'upside-down', page: f.page!, message: `page ${f.page} is turned ${f.seen} degrees` });
  });
  if (pages.length !== expectedPages) problems.push({ kind: 'missing', message: `${pages.length} printed pages found, expected ${expectedPages}` });

  return { pages, problems, ok: problems.length === 0, stack };
}
