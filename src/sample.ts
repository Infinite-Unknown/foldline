/**
 * The sample zine: "Keep It Alive", a pocket guide to houseplants. Original artwork drawn here as SVG
 * (two spot colours that overprint, like a riso print), so the first screen is never empty.
 */
const PINK = '#ff4fa7';
const BLUE = '#0068b5';
const INK = '#1c1a17';
const PAPER = '#fbf8f1';

type Motif = (x: number, y: number) => string;

const sun: Motif = (x, y) =>
  `<circle cx="${x}" cy="${y}" r="150" fill="${PINK}"/>` +
  Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return `<line x1="${x + Math.cos(a) * 190}" y1="${y + Math.sin(a) * 190}" x2="${x + Math.cos(a) * 270}" y2="${y + Math.sin(a) * 270}" stroke="${BLUE}" stroke-width="26" stroke-linecap="round"/>`;
  }).join('');
const drop: Motif = (x, y) =>
  `<path d="M${x} ${y - 230} C ${x + 60} ${y - 110} ${x + 170} ${y - 20} ${x + 170} ${y + 80} A 170 170 0 0 1 ${x - 170} ${y + 80} C ${x - 170} ${y - 20} ${x - 60} ${y - 110} ${x} ${y - 230} Z" fill="${BLUE}"/>` +
  `<circle cx="${x + 120}" cy="${y + 150}" r="80" fill="${PINK}" style="mix-blend-mode:multiply"/>`;
const leaf = (x: number, y: number, s: number, rot: number, fill: string) =>
  `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})"><path d="M0 0 C 60 -90 160 -110 220 -40 C 160 30 60 40 0 0 Z" fill="${fill}" style="mix-blend-mode:multiply"/><path d="M0 0 L 200 -40" stroke="${PAPER}" stroke-width="6"/></g>`;
const plant: Motif = (x, y) =>
  leaf(x, y, 1.5, -70, BLUE) + leaf(x, y, 1.3, -20, PINK) + leaf(x, y, 1.2, -140, PINK) + leaf(x, y, 1.0, -100, BLUE) +
  `<path d="M${x - 170} ${y} h340 l-40 260 h-260 z" fill="${INK}"/>`;
const soil: Motif = (x, y) =>
  [0, 1, 2, 3]
    .map((i) => `<rect x="${x - 260}" y="${y - 200 + i * 110}" width="520" height="90" rx="16" fill="${i % 2 ? PINK : BLUE}" opacity="${1 - i * 0.18}"/>`)
    .join('') + Array.from({ length: 9 }, (_, i) => `<circle cx="${x - 220 + i * 55}" cy="${y - 145 + (i % 3) * 110}" r="10" fill="${PAPER}"/>`).join('');
const pot: Motif = (x, y) =>
  `<path d="M${x - 220} ${y - 160} h440 l-60 360 h-320 z" fill="${PINK}"/><rect x="${x - 250}" y="${y - 200}" width="500" height="70" rx="10" fill="${BLUE}" style="mix-blend-mode:multiply"/>` +
  [0, 1, 2].map((i) => `<circle cx="${x - 60 + i * 60}" cy="${y + 230}" r="16" fill="${BLUE}"/>`).join('');
const bottle: Motif = (x, y) =>
  `<rect x="${x - 120}" y="${y - 120}" width="240" height="330" rx="40" fill="${BLUE}"/><rect x="${x - 50}" y="${y - 210}" width="100" height="100" fill="${INK}"/>` +
  `<rect x="${x - 120}" y="${y - 10}" width="240" height="110" fill="${PINK}" style="mix-blend-mode:multiply"/>`;
const bug: Motif = (x, y) =>
  `<ellipse cx="${x}" cy="${y + 30}" rx="150" ry="190" fill="${PINK}"/><circle cx="${x}" cy="${y - 170}" r="80" fill="${INK}"/>` +
  `<line x1="${x}" y1="${y - 150}" x2="${x}" y2="${y + 220}" stroke="${INK}" stroke-width="12"/>` +
  [-1, 1].flatMap((s) => [0, 1, 2].map((i) => `<line x1="${x + s * 140}" y1="${y - 40 + i * 90}" x2="${x + s * 250}" y2="${y - 80 + i * 110}" stroke="${BLUE}" stroke-width="18" stroke-linecap="round"/>`)).join('') +
  [-1, 1].map((s) => `<circle cx="${x + s * 70}" cy="${y + 40}" r="34" fill="${BLUE}" style="mix-blend-mode:multiply"/>`).join('');
const scissors: Motif = (x, y) =>
  `<circle cx="${x - 110}" cy="${y + 150}" r="80" fill="none" stroke="${PINK}" stroke-width="34"/><circle cx="${x + 110}" cy="${y + 150}" r="80" fill="none" stroke="${PINK}" stroke-width="34"/>` +
  `<path d="M${x - 70} ${y + 90} L ${x + 120} ${y - 250}" stroke="${BLUE}" stroke-width="40" stroke-linecap="round"/><path d="M${x + 70} ${y + 90} L ${x - 120} ${y - 250}" stroke="${BLUE}" stroke-width="40" stroke-linecap="round" style="mix-blend-mode:multiply"/>`;
const mist: Motif = (x, y) =>
  Array.from({ length: 14 }, (_, i) => `<circle cx="${x - 230 + (i % 5) * 115}" cy="${y - 200 + Math.floor(i / 5) * 140 + (i % 2) * 40}" r="${30 + (i % 4) * 14}" fill="${i % 3 ? BLUE : PINK}" style="mix-blend-mode:multiply"/>`).join('');
const cutting: Motif = (x, y) =>
  `<rect x="${x - 120}" y="${y - 30}" width="240" height="250" rx="30" fill="${BLUE}" opacity=".85"/>` + leaf(x, y - 30, 1.2, -60, PINK) + leaf(x, y - 30, 1.0, -120, PINK);
const seasons: Motif = (x, y) =>
  [0, 1, 2, 3].map((i) => `<path d="M${x} ${y} L ${x + Math.cos((i * Math.PI) / 2) * 260} ${y + Math.sin((i * Math.PI) / 2) * 260} A 260 260 0 0 1 ${x + Math.cos(((i + 1) * Math.PI) / 2) * 260} ${y + Math.sin(((i + 1) * Math.PI) / 2) * 260} Z" fill="${i % 2 ? PINK : BLUE}" opacity="${0.55 + i * 0.15}"/>`).join('');
const help: Motif = (x, y) => `<circle cx="${x}" cy="${y}" r="230" fill="${BLUE}"/><text x="${x}" y="${y + 110}" font-family="Georgia, serif" font-weight="700" font-size="340" text-anchor="middle" fill="${PINK}" style="mix-blend-mode:multiply">?</text>`;

interface PageDef {
  title: string;
  lines: string[];
  motif: Motif;
}

const DEFS: PageDef[] = [
  { title: 'Light', lines: ['Most leaves want bright,', 'indirect light. A metre', 'from a window is plenty.'], motif: sun },
  { title: 'Water', lines: ['Push a finger into the', 'soil. Dry to the first', 'knuckle? Then water.'], motif: drop },
  { title: 'Soil', lines: ['Loose mix, not garden', 'dirt. Roots need air', 'as much as water.'], motif: soil },
  { title: 'Pots', lines: ['No hole, no hope.', 'Drainage stops roots', 'sitting in a puddle.'], motif: pot },
  { title: 'Feeding', lines: ['Half-strength feed', 'once a month in spring', 'and summer. Rest in winter.'], motif: bottle },
  { title: 'Pests', lines: ['Check under leaves.', 'Wipe them with mild', 'soapy water weekly.'], motif: bug },
  { title: 'Repotting', lines: ['Roots out of the', 'bottom? Go one size', 'up, not three.'], motif: scissors },
  { title: 'Humidity', lines: ['Group plants together.', 'They share the damp', 'air they breathe out.'], motif: mist },
  { title: 'Cuttings', lines: ['Snip below a node,', 'stand it in water,', 'wait for white roots.'], motif: cutting },
  { title: 'Seasons', lines: ['Plants slow down when', 'days are short. So', 'should your watering.'], motif: seasons },
  { title: 'Help!', lines: ['Yellow leaves: too wet.', 'Crispy tips: too dry.', 'Leggy stems: more light.'], motif: help },
];

const W = 1000;
const H = 1414;

function frame(n: number, inner: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
    `<rect width="${W}" height="${H}" fill="${PAPER}"/>` +
    inner +
    `<text x="${W - 70}" y="${H - 70}" font-family="'Courier New', monospace" font-weight="700" font-size="64" text-anchor="end" fill="${INK}">${n}</text>` +
    `</svg>`
  );
}

function cover(): string {
  return frame(
    1,
    plant(500, 760) +
      `<text x="80" y="230" font-family="Georgia, serif" font-weight="700" font-size="170" fill="${INK}">Keep It</text>` +
      `<text x="80" y="400" font-family="Georgia, serif" font-weight="700" font-size="170" fill="${PINK}">Alive</text>` +
      `<text x="84" y="1230" font-family="Helvetica, Arial, sans-serif" font-size="52" fill="${INK}">a pocket guide to houseplants</text>`,
  );
}

function inner(n: number, d: PageDef): string {
  return frame(
    n,
    `<text x="80" y="200" font-family="Georgia, serif" font-weight="700" font-size="150" fill="${INK}">${d.title}</text>` +
      `<rect x="80" y="240" width="160" height="16" fill="${PINK}"/>` +
      d.motif(500, 690) +
      d.lines.map((l, i) => `<text x="80" y="${1110 + i * 74}" font-family="Helvetica, Arial, sans-serif" font-size="56" fill="${INK}">${l}</text>`).join(''),
  );
}

function back(n: number): string {
  return frame(
    n,
    leaf(500, 600, 2.2, -90, PINK) + leaf(500, 600, 1.9, -30, BLUE) + leaf(500, 600, 1.9, -150, BLUE) +
      `<text x="500" y="1000" font-family="Georgia, serif" font-weight="700" font-size="96" fill="${INK}" text-anchor="middle">The end.</text>` +
      `<text x="500" y="1090" font-family="Helvetica, Arial, sans-serif" font-size="48" fill="${INK}" text-anchor="middle">Now go water something.</text>` +
      `<text x="500" y="1180" font-family="Helvetica, Arial, sans-serif" font-size="40" fill="${BLUE}" text-anchor="middle">back cover</text>`,
  );
}

export interface SamplePage {
  name: string;
  svg: string;
}

/** Sample zine with `count` pages: a cover, `count - 2` inner pages, a back cover. */
export function samplePages(count: number): SamplePage[] {
  const out: SamplePage[] = [{ name: 'Cover', svg: cover() }];
  for (let i = 0; i < count - 2; i++) out.push({ name: DEFS[i % DEFS.length].title, svg: inner(i + 2, DEFS[i % DEFS.length]) });
  out.push({ name: 'Back cover', svg: back(count) });
  return out;
}

export const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
