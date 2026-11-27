import { describe, expect, it } from 'vitest';
import { impose, imposeBooklet, imposeMini, type Flip, type PaperSize } from '../src/fold/impose';
import { proof } from '../src/fold/paper';

const papers: PaperSize[] = ['a4', 'letter'];
const flips: Flip[] = ['short', 'long'];

const summary = (r: ReturnType<typeof proof>['reading']) =>
  r.pages.map((p) => `${p.page}${p.upright ? '' : `@${p.seen}`}`).join(' ') + (r.ok ? '' : `\n${r.problems.map((x) => x.message).join('\n')}`);

describe('mini zine', () => {
  for (const paper of papers) {
    it(`folds into pages 1-8, all upright (${paper})`, () => {
      const { reading } = proof(imposeMini(paper, 8));
      expect(summary(reading)).toBe('1 2 3 4 5 6 7 8');
    });
  }
});

describe('saddle-stitch booklet', () => {
  for (const paper of papers)
    for (const flip of flips)
      for (let n = 1; n <= 32; n++) {
        it(`${n} source pages, ${paper}, printer flips on ${flip} edge`, () => {
          const job = impose('booklet', paper, n, flip);
          const { reading } = proof(job, flip);
          expect(reading.problems).toEqual([]);
          expect(reading.pages.map((p) => p.page)).toEqual(Array.from({ length: job.pageCount }, (_, i) => i + 1));
        });
      }
});

describe('the check can fail', () => {
  it('a booklet prepared for short-edge flip, printed long-edge, shows upside-down pages', () => {
    const job = imposeBooklet('a4', 16, 'short');
    const { reading } = proof(job, 'long');
    expect(reading.ok).toBe(false);
    const upside = reading.problems.filter((p) => p.kind === 'upside-down').map((p) => p.page);
    // every back-side page reads upside down
    expect(upside.length).toBe(8);
  });

  it('a mini zine with the top row printed the right way up is caught', () => {
    const job = imposeMini('a4', 8);
    for (const s of job.sides[0].slots[0]) s.rot = 0;
    const { reading } = proof(job);
    expect(reading.problems.filter((p) => p.kind === 'upside-down').map((p) => p.page).sort()).toEqual([2, 3, 4, 5]);
  });

  it('a mini zine with two pages swapped is caught', () => {
    const job = imposeMini('a4', 8);
    const [a, b] = [job.sides[0].slots[1][0], job.sides[0].slots[1][1]];
    [a.page, b.page] = [b.page, a.page];
    const { reading } = proof(job);
    expect(reading.problems.some((p) => p.kind === 'order')).toBe(true);
  });
});

describe('the paper cannot tear', () => {
  it('pushing the mini zine into a cross without the cut tears the paper', async () => {
    const { planFor } = await import('../src/fold/paper');
    const { Simulation, TearError } = await import('../src/fold/sim');
    const plan = planFor(imposeMini('a4', 8), 'short');
    plan.steps = plan.steps.filter((s) => s.id !== 'cut');
    expect(() => new Simulation(plan)).toThrow(TearError);
  });
});

describe('blank pages', () => {
  it('a 10-page booklet keeps the last page on the back cover; blanks go inside the back cover', () => {
    const job = imposeBooklet('a4', 10, 'short');
    expect(job.pageCount).toBe(12);
    expect(job.placed).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 12]);
    expect(job.pads).toEqual([10, 11]);
  });
  for (let n = 3; n <= 32; n++) {
    it(`${n} pages: every page placed once, last page on the back, still folds right`, () => {
      const job = imposeBooklet('letter', n, 'long');
      expect(new Set([...job.placed, ...job.pads]).size).toBe(job.pageCount);
      expect(job.placed[n - 1]).toBe(job.pageCount);
      expect(proof(job).reading.ok).toBe(true);
    });
  }
  it('a 6-page mini zine puts its back cover on page 8', () => {
    const job = imposeMini('a4', 6);
    expect(job.placed).toEqual([1, 2, 3, 4, 5, 8]);
    expect(job.pads).toEqual([6, 7]);
  });
});
