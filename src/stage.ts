/**
 * Draws the simulator's panels in CSS 3D. Every frame comes straight from Simulation.at(): the stage has
 * no animation of its own, so what you watch is what the checker folded.
 */
import { apply, applyDir, mul, type Mat } from './fold/math';
import type { Face, Simulation } from './fold/sim';

const K = 3; // px per mm at camera scale 1

export interface FaceArt {
  /** Image URL for a booklet page, or null for unprinted paper. */
  url(page: number | null, pad: boolean): string | null;
  /**
   * Clear space around the art on a face, mm, as the PDF will print it; `edge` marks which sides of the
   * face are the paper's outer edge. Sides are as seen looking at that face.
   */
  inset(panelId: string, side: 'front' | 'back'): { t: number; r: number; b: number; l: number; edge: { t: boolean; r: boolean; b: boolean; l: boolean } };
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** Eases a 0..1 ramp in and out, so the camera never starts or stops with a jerk. */
const smooth = (v: number) => v * v * (3 - 2 * v);

interface PanelEl {
  id: string;
  root: HTMLDivElement;
  front: HTMLDivElement;
  back: HTMLDivElement;
  shadeF: HTMLDivElement;
  shadeB: HTMLDivElement;
  labels: HTMLElement[];
  slit?: HTMLDivElement;
}

export class Stage {
  readonly el: HTMLDivElement;
  private cam: HTMLDivElement;
  private world: HTMLDivElement;
  private panels: PanelEl[] = [];
  private sim!: Simulation;
  private orders: Map<string, number>[] = [];
  private camAt: { cx: number; cy: number; w: number; h: number }[] = [];
  private cutStep = -1;
  progress = 0;

  constructor(host: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'stage-view';
    this.cam = document.createElement('div');
    this.cam.className = 'cam';
    this.world = document.createElement('div');
    this.world.className = 'world';
    this.cam.append(this.world);
    this.el.append(this.cam);
    host.append(this.el);
    new ResizeObserver(() => this.render()).observe(this.el);
  }

  get steps() {
    return this.sim.plan.steps.length;
  }

  load(sim: Simulation, art: FaceArt) {
    this.sim = sim;
    this.world.replaceChildren();
    this.panels = [];
    const { paper, steps } = sim.plan;
    this.cutStep = steps.findIndex((s) => s.cut?.length);
    const slitPanels = new Set<string>();
    if (this.cutStep >= 0) {
      for (const c of steps[this.cutStep].cut!) {
        const h = paper.hinges.find((x) => x.id === c)!;
        slitPanels.add(h.b);
      }
    }
    const creaseEdges = (id: string) => {
      const p = paper.panels.find((x) => x.id === id)!;
      const e = { l: false, r: false, t: false, b: false };
      for (const h of paper.hinges) {
        if (h.a !== id && h.b !== id) continue;
        if (h.p[0] === h.q[0]) {
          if (Math.abs(h.p[0] - p.x0) < 1e-6) e.l = true;
          else e.r = true;
        } else if (Math.abs(h.p[1] - p.y1) < 1e-6) e.t = true;
        else e.b = true;
      }
      return e;
    };
    for (const p of paper.panels) {
      const root = document.createElement('div');
      root.className = 'panel';
      root.dataset.panel = p.id;
      root.style.width = `${(p.x1 - p.x0) * K}px`;
      root.style.height = `${(p.y1 - p.y0) * K}px`;
      const labelsOut: HTMLElement[] = [];
      const mk = (f: Face, side: 'front' | 'back') => {
        const d = document.createElement('div');
        d.className = `face ${side}`;
        const url = art.url(f.page, !!f.pad);
        const ins = art.inset(p.id, side);
        if (url) {
          const img = document.createElement('img');
          img.src = url;
          img.alt = f.page ? `page ${f.page}` : '';
          img.draggable = false;
          // the same box the PDF draws into
          Object.assign(img.style, { top: `${ins.t * K}px`, left: `${ins.l * K}px`, width: `calc(100% - ${(ins.l + ins.r) * K}px)`, height: `calc(100% - ${(ins.t + ins.b) * K}px)` });
          img.style.transform = `rotate(${-f.rot}deg)`;
          d.append(img);
          d.classList.add('printed');
        } else if (f.page !== null && f.pad) {
          d.classList.add('pad');
        }
        if (f.page !== null) {
          // the strip along the paper edge a printer cannot reach
          for (const k of ['t', 'r', 'b', 'l'] as const) {
            if (!ins.edge[k]) continue;
            const band = document.createElement('i');
            band.className = `safe ${k}`;
            band.style.setProperty('--m', `${ins[k] * K}px`);
            d.append(band);
            labelsOut.push(band);
          }
        }
        const shade = document.createElement('div');
        shade.className = 'shade';
        d.append(shade);
        return { d, shade };
      };
      const F = mk(p.front, 'front');
      const B = mk(p.back, 'back');
      const labels: HTMLElement[] = [...labelsOut];
      for (const [f, d] of [
        [p.front, F.d],
        [p.back, B.d],
      ] as const) {
        if (f.page === null) continue;
        const l = document.createElement('span');
        l.className = 'plabel';
        l.textContent = f.pad ? `${f.page} blank` : String(f.page);
        l.style.transform = `rotate(${-f.rot}deg)`;
        d.append(l);
        labels.push(l);
      }
      const e = creaseEdges(p.id);
      for (const [k, on] of Object.entries(e)) {
        if (!on) continue;
        for (const d of [F.d, B.d]) {
          const c = document.createElement('i');
          c.className = `crease ${k}`;
          d.append(c);
        }
      }
      let slit: HTMLDivElement | undefined;
      if (slitPanels.has(p.id)) {
        slit = document.createElement('div');
        slit.className = 'slit';
        F.d.append(slit);
      }
      root.append(F.d, B.d);
      const sheets = new Set(paper.panels.map((x) => x.sheet)).size;
      if (sheets > 1 && p.id.endsWith('r0c0')) {
        const tag = document.createElement('span');
        tag.className = 'sheet-tag mono';
        tag.textContent = `sheet ${p.sheet + 1}`;
        root.append(tag);
        labels.push(tag);
      }
      this.world.append(root);
      this.panels.push({ id: p.id, root, front: F.d, back: B.d, shadeF: F.shade, shadeB: B.shade, labels, slit });
    }
    // stacking order after each step, as height offsets
    this.orders = [];
    for (let k = 0; k <= steps.length; k++) {
      const order = sim.stackOrder(k);
      this.orders.push(new Map(order.map((id, i) => [id, order.length - 1 - i] as const)));
    }
    // camera framing at the end of each step
    this.camAt = sim.ends.map((m) => this.frameFor(m));
    this.render();
  }

  private frameFor(ms: Map<string, Mat>) {
    let z0 = Infinity,
      z1 = -Infinity;
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const p of this.sim.plan.paper.panels) {
      const m = ms.get(p.id)!;
      for (const [x, y] of [
        [p.x0, p.y0],
        [p.x1, p.y0],
        [p.x1, p.y1],
        [p.x0, p.y1],
      ]) {
        const w = apply(m, [x, y, 0]);
        x0 = Math.min(x0, w[0]);
        x1 = Math.max(x1, w[0]);
        y0 = Math.min(y0, w[1]);
        y1 = Math.max(y1, w[1]);
        z0 = Math.min(z0, w[2]);
        z1 = Math.max(z1, w[2]);
      }
    }
    // seen tipped back, paper standing up in z takes screen height too
    const tilt = (36 * Math.PI) / 180;
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: Math.max(y1 - y0, (y1 - y0) * Math.cos(tilt) + (z1 - z0) * Math.sin(tilt)) };
  }

  /** Where step k's progress t is, as one number. */
  setProgress(p: number) {
    this.progress = clamp(p, 0, this.steps);
    this.render();
  }

  /** Screen rectangle of a panel (for the video's callouts and tests). */
  panelRect(id: string) {
    return this.panels.find((p) => p.id === id)?.root.getBoundingClientRect();
  }

  render() {
    if (!this.sim) return;
    const n = this.steps;
    const p = this.progress;
    const k = Math.min(Math.floor(p), n - 1);
    const t = p >= n ? 1 : easeInOut(p - k);
    const frame = p <= 0 ? this.sim.ends[0] : this.sim.at(k, t);

    // camera: fit the paper, eased between step ends
    const vw = this.el.clientWidth || 800;
    const vh = this.el.clientHeight || 600;
    const fit = (c: { w: number; h: number }) => Math.min((vw * 0.78) / (c.w * K), (vh * 0.7) / (c.h * K), 2.4);
    const a = this.camAt[p <= 0 ? 0 : k];
    const b = this.camAt[p <= 0 ? 0 : k + 1];
    const cx = a.cx + (b.cx - a.cx) * t;
    const cy = a.cy + (b.cy - a.cy) * t;
    const s = fit(a) + (fit(b) - fit(a)) * t;
    // tilt: flat sheet seen from above; tips back while folding; settles for the closed booklet
    const tilt = p <= 0 ? 0 : p >= n ? 24 : 38 * smooth(clamp(p / 0.6)) - (p > n - 1 ? 14 * t : 0);
    // a little yaw while folding, so panels turning about a vertical crease are never seen edge-on
    const yaw = -18 * Math.min(smooth(clamp(p / 0.4)), smooth(clamp((n - p) / 0.3)));
    this.cam.style.transform = `translate(${vw / 2}px, ${vh / 2}px) scale(${s}) rotateX(${tilt}deg) rotateY(${yaw}deg) translate(${-cx * K}px, ${cy * K}px)`;

    const ordA = this.orders[p <= 0 ? 0 : k];
    const ordB = this.orders[p <= 0 ? 0 : k + 1];
    const tr = (tilt * Math.PI) / 180;
    const L = [-0.35, 0.55, 0.76];
    const flat = 1 - clamp(p / 0.35);
    for (const el of this.panels) {
      const panel = this.sim.plan.paper.panels.find((x) => x.id === el.id)!;
      const T = frame.get(el.id)!;
      const rank = t < 0.5 ? ordA.get(el.id)! : ordB.get(el.id)!;
      const lift: Mat = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, rank * 0.25];
      const A: Mat = [1 / K, 0, 0, panel.x0, 0, -1 / K, 0, panel.y1, 0, 0, 1 / K, 0];
      const D: Mat = [K, 0, 0, 0, 0, -K, 0, 0, 0, 0, K, 0];
      const M = mul(D, mul(lift, mul(T, A)));
      el.root.style.transform = `matrix3d(${M[0]},${M[4]},${M[8]},0,${M[1]},${M[5]},${M[9]},0,${M[2]},${M[6]},${M[10]},0,${M[3]},${M[7]},${M[11]},1)`;
      // light: world normal tipped by the camera tilt
      const nW = applyDir(T, [0, 0, 1]);
      const nz = nW[2] * Math.cos(tr) - nW[1] * Math.sin(tr);
      const ny = nW[1] * Math.cos(tr) + nW[2] * Math.sin(tr);
      const lit = Math.abs(nW[0] * L[0] + ny * L[1] + nz * L[2]);
      const shade = clamp(0.34 * (1 - lit));
      el.shadeF.style.opacity = String(shade);
      el.shadeB.style.opacity = String(shade);
      for (const l of el.labels) l.style.opacity = String(flat);
      if (el.slit) {
        const c = this.cutStep;
        const v = p <= c ? 0 : p >= c + 1 ? 1 : easeInOut(p - c);
        el.slit.style.setProperty('--cut', String(v));
      }
    }
    this.el.dataset.step = p >= n ? 'done' : p <= 0 ? 'flat' : this.sim.plan.steps[k].id;
  }
}
