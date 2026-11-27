import '@fontsource-variable/bricolage-grotesque';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './style.css';
import { impose, type Flip, type Format, type PaperSize, type PrintJob } from './fold/impose';
import { proof } from './fold/paper';
import type { ReadFace, Reading, Simulation } from './fold/sim';
import { Stage } from './stage';
import { samplePages, svgUrl } from './sample';
import { buildPdf, cellInsets, type PageImage } from './pdf';

interface Page {
  id: string;
  name: string;
  url: string;
  svg?: string;
  file?: File;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let uid = 0;

const state = {
  format: 'mini' as Format,
  paper: 'a4' as PaperSize,
  flip: 'short' as Flip,
  other: false,
  pages: [] as Page[],
  progress: 0,
  view: 'sheet' as 'sheet' | 'read',
  spread: 0,
  sample: true,
};

let job: PrintJob;
let sim: Simulation;
let reading: Reading;
const stage = new Stage($('stage-host'));
stage.el.id = 'paper-view';

/* ---------- pages ---------- */

function loadSample() {
  for (const p of state.pages) if (p.file) URL.revokeObjectURL(p.url);
  const n = state.format === 'mini' ? 8 : 12;
  state.pages = samplePages(n).map((s) => ({ id: `p${uid++}`, name: s.name, svg: s.svg, url: svgUrl(s.svg) }));
  state.sample = true;
}

function addFiles(files: FileList | File[]) {
  const imgs = [...files].filter((f) => /^image\/(png|jpeg|webp)$/.test(f.type));
  const skipped = [...files].length - imgs.length;
  if (state.sample) {
    state.pages = [];
    state.sample = false;
  }
  for (const f of imgs) state.pages.push({ id: `p${uid++}`, name: f.name.replace(/\.[^.]+$/, ''), url: URL.createObjectURL(f), file: f });
  if (state.format === 'mini' && state.pages.length > 8) setFormat('booklet', false);
  update();
  if (skipped) notice(`${skipped} file${skipped > 1 ? 's were' : ' was'} skipped: only PNG, JPG and WebP images can be pages.`);
}

let noticeTimer = 0;
function notice(msg: string) {
  const n = $('pages-notice');
  n.textContent = msg;
  n.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => (n.hidden = true), 6000);
}

function bookletPageOf(i: number) {
  return job?.placed[i] ?? i + 1;
}

function renderStrip() {
  const strip = $('strip');
  strip.replaceChildren(
    ...state.pages.map((p, i) => {
      const li = document.createElement('li');
      li.className = 'thumb';
      li.draggable = true;
      li.dataset.i = String(i);
      li.innerHTML = `<img alt="" src="${p.url}" draggable="false"><span class="cap"><span class="n mono">${bookletPageOf(i)}</span><span class="name"></span></span><button class="x" aria-label="Remove ${p.name}"><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg></button>`;
      li.querySelector('.name')!.textContent = i === 0 ? 'Cover' : p.name;
      li.querySelector('.x')!.addEventListener('click', (e) => {
        e.stopPropagation();
        const [gone] = state.pages.splice(i, 1);
        if (gone.file) URL.revokeObjectURL(gone.url);
        state.sample = false;
        update();
      });
      li.addEventListener('dragstart', (e) => {
        e.dataTransfer!.setData('text/x-foldline', String(i));
        e.dataTransfer!.effectAllowed = 'move';
        li.classList.add('dragging');
      });
      li.addEventListener('dragend', () => li.classList.remove('dragging'));
      li.addEventListener('dragover', (e) => {
        if (!e.dataTransfer?.types.includes('text/x-foldline')) return;
        e.preventDefault();
        li.classList.add('over');
      });
      li.addEventListener('dragleave', () => li.classList.remove('over'));
      li.addEventListener('drop', (e) => {
        const from = Number(e.dataTransfer?.getData('text/x-foldline'));
        li.classList.remove('over');
        if (Number.isNaN(from) || e.dataTransfer?.files.length) return;
        e.preventDefault();
        e.stopPropagation();
        movePage(from, i);
      });
      return li;
    }),
  );
  fadeEdges(strip);
  const n = state.pages.length;
  $('page-count').textContent = job && job.pageCount !== n ? `${n} + ${job.pageCount - n} blank` : String(n);
}

export function movePage(from: number, to: number) {
  if (from === to) return;
  const [p] = state.pages.splice(from, 1);
  state.pages.splice(to, 0, p);
  update();
}

/** Marks which edge of a scroll area has more content, so the CSS can fade it. */
function fadeEdges(el: HTMLElement) {
  const start = el.scrollTop > 2;
  const end = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
  const v = start && end ? 'both' : start ? 'start' : end ? 'end' : '';
  if (v) el.dataset.more = v;
  else delete el.dataset.more;
}
for (const id of ['strip', 'reading']) {
  const el = $(id);
  el.addEventListener('scroll', () => fadeEdges(el), { passive: true });
  new ResizeObserver(() => fadeEdges(el)).observe(el);
}

/* ---------- proof ---------- */

const srcFor = (page: number | null) => {
  if (page === null) return null;
  const i = job.placed.indexOf(page);
  return i >= 0 ? state.pages[i] : null;
};

function renderProof(landed: boolean) {
  const list = $('reading');
  const problems = reading.problems;
  const byPage = new Map<number, string[]>();
  for (const p of problems) if (p.page) byPage.set(p.page, [...(byPage.get(p.page) ?? []), p.kind]);
  list.classList.toggle('landed', landed);
  list.replaceChildren(
    ...reading.pages.map((f, i) => {
      const li = document.createElement('li');
      li.style.setProperty('--i', String(i));
      const wrongPlace = f.page !== i + 1;
      const bad = wrongPlace || !f.upright;
      li.className = bad ? 'bad' : 'good';
      const src = srcFor(f.page);
      const what = f.pad ? 'blank page' : src ? src.name : `page ${f.page}`;
      li.innerHTML = `<span class="pos mono">${i + 1}</span><span class="mini"><img alt="" src="${src?.url ?? ''}" style="transform:rotate(${-f.seen}deg)" ${src ? '' : 'hidden'}></span><span class="desc"><b></b><small></small></span><span class="mark" aria-hidden="true">${bad ? '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'}</span>`;
      li.querySelector('b')!.textContent = what;
      li.querySelector('small')!.textContent = !landed
        ? 'not read yet'
        : wrongPlace
        ? `page ${f.page} lands here${f.upright ? '' : ', upside down'}`
        : f.upright
          ? f.pad
            ? 'added so the sheets fill up'
            : 'right way up'
          : 'upside down';
      return li;
    }),
  );
  fadeEdges(list);
  const verdict = $('verdict');
  const badge = $('badge');
  if (!landed) {
    verdict.textContent = 'Fold it to read the booklet page by page.';
    verdict.className = 'verdict';
    badge.textContent = '';
    badge.className = 'badge';
    return;
  }
  const n = reading.pages.length;
  // the badge is stamped once the rows have been counted off
  badge.style.setProperty('--d', `${Math.min(n, 12) * 45 + 120}ms`);
  const badPages = new Set(problems.filter((p) => p.page).map((p) => p.page));
  if (reading.ok) {
    verdict.textContent = `All ${n} pages in order and the right way up.`;
    verdict.className = 'verdict ok';
    badge.textContent = 'Ready to print';
    badge.className = 'badge ok';
  } else {
    const other = problems.filter((p) => !p.page).map((p) => p.message);
    verdict.textContent = `${badPages.size} of ${n} pages would come out wrong.${other.length ? ' ' + other.join('. ') + '.' : ''}`;
    verdict.className = 'verdict bad';
    badge.textContent = 'Do not print';
    badge.className = 'badge bad';
  }
}

/* ---------- reader ---------- */

function spreads(): [ReadFace | null, ReadFace | null][] {
  const ps = reading.pages;
  const out: [ReadFace | null, ReadFace | null][] = [[null, ps[0] ?? null]];
  for (let i = 1; i < ps.length; i += 2) out.push([ps[i] ?? null, ps[i + 1] ?? null]);
  return out;
}

function renderReader(dir = 0) {
  const all = spreads();
  state.spread = Math.max(0, Math.min(all.length - 1, state.spread));
  const [l, r] = all[state.spread];
  const side = (f: ReadFace | null, which: string) => {
    if (!f) return `<div class="leaf ${which} empty"></div>`;
    const src = srcFor(f.page);
    const pos = reading.pages.indexOf(f) + 1;
    const bad = f.page !== pos || !f.upright;
    return `<figure class="leaf ${which} ${bad ? 'bad' : ''}">${src ? `<img alt="Page ${f.page}" src="${src.url}" style="transform:rotate(${-f.seen}deg)">` : `<span class="blank">blank page</span>`}<figcaption class="mono">${bad ? `page ${f.page}${f.upright ? '' : ', upside down'}` : pos}</figcaption></figure>`;
  };
  const sp = $('spread');
  sp.innerHTML = side(l, 'l') + side(r, 'r');
  sp.dataset.dir = String(dir);
  sp.classList.remove('turn');
  void sp.offsetWidth;
  if (dir && !reduce.matches) sp.classList.add('turn');
  const lp = l ? reading.pages.indexOf(l) + 1 : null;
  const rp = r ? reading.pages.indexOf(r) + 1 : null;
  $('spread-label').textContent = state.spread === 0 ? 'Cover' : rp && state.spread === all.length - 1 && !r ? `${lp}` : `${lp ?? ''}${lp && rp ? ' - ' : ''}${rp ?? ''}`;
  ($('prev') as HTMLButtonElement).disabled = state.spread === 0;
  ($('next') as HTMLButtonElement).disabled = state.spread === all.length - 1;
}

function setView(v: 'sheet' | 'read') {
  state.view = v;
  $('reader').hidden = v !== 'read';
  stage.el.classList.toggle('away', v === 'read');
  for (const b of $('view-switch').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === v));
  if (v === 'read') renderReader();
}

/* ---------- fold ---------- */

let anim = 0;
function setProgress(p: number) {
  state.progress = p;
  stage.setProgress(p);
  const n = stage.steps;
  const scrub = $('scrub') as HTMLInputElement;
  scrub.value = String(p);
  scrub.style.setProperty('--f', String(Math.min(1, p / n)));
  const k = Math.min(n - 1, Math.floor(p));
  const done = p >= n;
  const steps = sim.plan.steps;
  $('step-now').innerHTML =
    p <= 0
      ? `<span class="mono">${n} steps</span> This is the printed ${job.sheets > 1 ? 'set of sheets' : 'sheet'}. The hatched edge is paper a printer cannot reach, so the art stays inside it.`
      : `<span class="mono">Step ${done ? n : k + 1} of ${n}</span> ${steps[done ? n - 1 : k].say}`;
  for (const [i, li] of [...$('ticks').children].entries()) {
    li.classList.toggle('past', p >= i + 1);
    li.classList.toggle('now', !done && p > 0 && k === i);
  }
  const wasDone = $('reading').classList.contains('landed');
  if (done !== wasDone) renderProof(done);
  $('view-switch').hidden = !done;
  if (!done && state.view === 'read') setView('sheet');
  $('fold-label').textContent = anim ? 'Pause' : done ? 'Unfold' : p > 0 ? 'Keep folding' : 'Fold it';
  document.body.dataset.folded = String(done);
}

function play(to: number) {
  cancelAnimationFrame(anim);
  const from = state.progress;
  if (reduce.matches) {
    // step by step, no movement
    let p = from;
    const dir = Math.sign(to - from);
    const tick = () => {
      p = dir > 0 ? Math.min(to, Math.floor(p + 1)) : Math.max(to, Math.ceil(p - 1));
      // the last step clears the timer first, so the button reads Unfold rather than Pause
      if (p === to) anim = 0;
      setProgress(p);
      // reduced motion: no movement, a short crossfade between steps
      stage.el.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' });
      if (p !== to) anim = window.setTimeout(tick, 450) as unknown as number;
    };
    anim = window.setTimeout(tick, 0) as unknown as number;
    return;
  }
  const perStep = to > from ? 820 : 260;
  const dur = Math.abs(to - from) * perStep;
  const t0 = performance.now();
  const frame = (now: number) => {
    const u = Math.min(1, (now - t0) / dur);
    setProgress(from + (to - from) * u);
    if (u < 1) anim = requestAnimationFrame(frame);
    else {
      anim = 0;
      setProgress(to);
    }
  };
  anim = requestAnimationFrame(frame);
  setProgress(from);
}

function stop() {
  cancelAnimationFrame(anim);
  clearTimeout(anim);
  anim = 0;
  if (sim) setProgress(state.progress);
}

/* ---------- update ---------- */

function update() {
  stop();
  const n = state.pages.length;
  const usable = state.format === 'mini' ? Math.min(8, n) : Math.min(32, n);
  if (n === 0) {
    loadSample();
    return update();
  }
  job = impose(state.format, state.paper, usable, state.flip);
  if (state.format === 'mini' && n > 8) notice(`A mini zine holds 8 pages. Pages after 8 are left out; switch to Booklet to use all ${n}.`);
  if (state.format === 'booklet' && n > 32) notice(`A stapled booklet here holds up to 32 pages. Pages after 32 are left out.`);
  const printerFlip: Flip = state.other ? (state.flip === 'short' ? 'long' : 'short') : state.flip;
  ({ sim, reading } = proof(job, printerFlip));
  stage.load(sim, {
    url: (page) => srcFor(page)?.url ?? null,
    inset: (id, side) => {
      const [, r, c] = id.match(/r(\d+)c(\d+)/)!.map(Number);
      const i = cellInsets(job.cols, job.rows, r, c);
      const edge = { t: r === 0, b: r === job.rows - 1, l: c === 0, r: c === job.cols - 1 };
      // the back face is seen from behind: left and right swap
      return side === 'front' ? { ...i, edge } : { t: i.t, b: i.b, l: i.r, r: i.l, edge: { t: edge.t, b: edge.b, l: edge.r, r: edge.l } };
    },
  });
  // ticks
  $('ticks').replaceChildren(
    ...sim.plan.steps.map((s, i) => {
      const li = document.createElement('li');
      li.title = s.say;
      li.style.setProperty('--x', String((i + 1) / sim.plan.steps.length));
      li.innerHTML = `<button aria-label="Go to step ${i + 1}"><span class="mono">${i + 1}</span></button>`;
      li.querySelector('button')!.addEventListener('click', () => play(i + 1));
      return li;
    }),
  );
  const scrub = $('scrub') as HTMLInputElement;
  scrub.max = String(sim.plan.steps.length);
  for (const [id, v] of [
    ['format', state.format],
    ['paper', state.paper],
    ['flip', state.flip],
  ] as const)
    for (const b of $(id).querySelectorAll('button')) b.setAttribute('aria-checked', String(b.dataset.v === v));
  ($('other') as HTMLInputElement).checked = state.other;
  $('printer').hidden = state.format !== 'booklet';
  $('print-tip').textContent =
    state.format === 'mini'
      ? 'Print one side only, at actual size (100%), on one sheet. Then follow the fold steps.'
      : state.other
        ? `Preview only: this is what a printer that flips on the ${state.flip === 'short' ? 'long' : 'short'} edge would make. The PDF is still prepared for ${state.flip} edge.`
        : `Print on both sides, flip on ${state.flip} edge, at actual size (100%). ${job.sheets} sheet${job.sheets > 1 ? 's' : ''}.`;
  renderStrip();
  renderProof(false);
  setView('sheet');
  setProgress(0);
}

function setFormat(f: Format, rerender = true) {
  if (state.format === f) return;
  state.format = f;
  if (state.sample) loadSample();
  if (rerender) update();
}

/* ---------- PDF ---------- */

async function rasterSvg(svg: string): Promise<PageImage> {
  const img = new Image();
  img.src = svgUrl(svg);
  await img.decode();
  const w = 1500;
  const h = Math.round((w * img.naturalHeight) / img.naturalWidth);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.drawImage(img, 0, 0, w, h);
  const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/png'));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), type: 'png', width: w, height: h };
}

async function fileImage(f: File, url: string): Promise<PageImage> {
  const img = new Image();
  img.src = url;
  await img.decode();
  if (f.type === 'image/png' || f.type === 'image/jpeg') {
    return { bytes: new Uint8Array(await f.arrayBuffer()), type: f.type === 'image/png' ? 'png' : 'jpg', width: img.naturalWidth, height: img.naturalHeight };
  }
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  c.getContext('2d')!.drawImage(img, 0, 0);
  const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/png'));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), type: 'png', width: c.width, height: c.height };
}

async function downloadPdf() {
  const btn = $('pdf') as HTMLButtonElement;
  btn.disabled = true;
  btn.classList.add('busy');
  try {
    const bytes = await buildPdf(job, async (page) => {
      const src = srcFor(page);
      if (!src) return null;
      return src.svg ? rasterSvg(src.svg) : fileImage(src.file!, src.url);
    });
    const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `foldline-${state.format === 'mini' ? 'mini-zine' : `booklet-${job.pageCount}p`}-${state.paper}.pdf`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    (window as unknown as { __lastPdf: Uint8Array }).__lastPdf = bytes;
  } catch (e) {
    notice(`Could not make the PDF: ${(e as Error).message}`);
  } finally {
    btn.disabled = false;
    btn.classList.remove('busy');
  }
}

/* ---------- wiring ---------- */

for (const id of ['format', 'paper', 'flip'] as const) {
  $(id).addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b?.dataset.v) return;
    if (id === 'format') setFormat(b.dataset.v as Format);
    else if (id === 'paper') {
      state.paper = b.dataset.v as PaperSize;
      update();
    } else {
      state.flip = b.dataset.v as Flip;
      update();
    }
  });
}
$('other').addEventListener('change', (e) => {
  state.other = (e.target as HTMLInputElement).checked;
  const wasDone = state.progress >= stage.steps;
  update();
  if (wasDone) play(stage.steps);
});
$('fold').addEventListener('click', () => {
  if (anim) return stop();
  if (state.progress >= stage.steps) play(0);
  else play(stage.steps);
});
$('scrub').addEventListener('input', (e) => {
  // read the value first: stop() redraws the current progress, which resets the slider
  const v = Number((e.target as HTMLInputElement).value);
  stop();
  setProgress(v);
});
$('file').addEventListener('change', (e) => {
  const input = e.target as HTMLInputElement;
  if (input.files?.length) addFiles(input.files);
  input.value = '';
});
$('sample').addEventListener('click', () => {
  loadSample();
  update();
});
$('clear').addEventListener('click', () => {
  for (const p of state.pages) if (p.file) URL.revokeObjectURL(p.url);
  state.pages = [];
  state.sample = false;
  loadSample();
  update();
});
$('pdf').addEventListener('click', downloadPdf);
$('prev').addEventListener('click', () => {
  state.spread--;
  renderReader(-1);
});
$('next').addEventListener('click', () => {
  state.spread++;
  renderReader(1);
});
$('view-switch').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (b?.dataset.v) setView(b.dataset.v as 'sheet' | 'read');
});
document.addEventListener('keydown', (e) => {
  if (state.view !== 'read' || (e.target as HTMLElement).closest('input')) return;
  if (e.key === 'ArrowRight' && !($('next') as HTMLButtonElement).disabled) $('next').click();
  if (e.key === 'ArrowLeft' && !($('prev') as HTMLButtonElement).disabled) $('prev').click();
});
// drop files anywhere on the page
addEventListener('dragover', (e) => {
  if (e.dataTransfer?.types.includes('Files')) {
    e.preventDefault();
    document.body.classList.add('dropping');
  }
});
addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) document.body.classList.remove('dropping');
});
addEventListener('drop', (e) => {
  document.body.classList.remove('dropping');
  if (e.dataTransfer?.files.length) {
    e.preventDefault();
    addFiles(e.dataTransfer.files);
  }
});

loadSample();
update();

// hooks for scripted runs and the demo recording
Object.assign(window, {
  foldline: {
    state,
    get job() {
      return job;
    },
    get reading() {
      return reading;
    },
    stage,
    play,
    setProgress,
    movePage,
    update,
    setView,
  },
});
