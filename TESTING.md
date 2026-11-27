# Testing Foldline

Foldline's promise is "what you see fold is what you will print". Three kinds of test hold it to that.

## 1. The fold simulator checks the layout (`tests/fold.test.ts`)

The page layout (`src/fold/impose.ts`) and the paper (`src/fold/sim.ts`, `src/fold/paper.ts`) are separate pieces of code. The simulator knows nothing about page numbers: it prints the PDF pages onto virtual paper the way a printer would (including which way a duplex printer turns the sheet), folds the paper the way the fold guide says, and then reads the booklet cover to cover.

It checks, for every format and page count:

- reading order is 1, 2, 3 ... N, and every page is the right way up;
- no crease tears during a fold (checked part-way through each step and at its end);
- the closed booklet is flat and every panel sits on the same footprint;
- creases between different leaves lie on the spine, so the booklet can open.

Cases run: mini zine on A4 and Letter; stapled booklets of 1 to 32 pages, on A4 and Letter, for printers that flip on the short edge and on the long edge.

A checker that cannot fail proves nothing, so these must fail, and do:

- a booklet prepared for short-edge flip but printed long-edge (every back page reads upside down, and out of order);
- a mini zine with the top row printed the right way up (pages 2-5 come out upside down);
- a mini zine with two pages swapped;
- pushing the mini zine into its cross without making the cut first (the paper tears).

## 2. The print file (`tests/pdf.test.ts`)

Every page is placed exactly once, all artwork sits inside the 5 mm margin a printer cannot reach, and there is one sheet-sized PDF page per printed side.

## 3. Scripted first-use runs (`scripts/e2e.mjs`)

A browser script plays a first-time visitor against the built site, using only what is on screen: button labels, the proof list, the reader. These are scripted runs, not sessions with real people, and nothing here was printed on a real printer.

| Run | What it does | Checks |
|---|---|---|
| Sample mini zine | Fold it, read every spread, download the PDF, drag the fold slider back | proof says all 8 in order; 5 spreads; PDF is one A4 landscape page; 3 clicks from opening to PDF; dragging the slider back to step 3 unfolds the paper |
| 10-page booklet | Upload 10 page images, the last one a back cover | switches to Booklet; 12 pages with 2 blanks; the back cover is the back of the booklet; no blank right after the cover |
| Long-edge printer | Pick "Long edge", fold, then "What if it flips the other way?" | correct when matched; flagged as wrong when not |
| Full-bleed art | Upload 8 full-bleed pages | the preview keeps art inside the printable area exactly like the PDF |
| Phone | 375 px wide | no sideways scrolling; "Fold it" on the first screen; no console errors |
| Reorder and remove | Drag page 3 onto page 2, remove a page, fold | order swaps; 7 pages + 1 blank inside the back cover; still folds right |

Latest run: 21 of 21 checks pass (`assets/e2e-results-final.json`).

## What testing changed

Dated log, newest last.

**2026-11-27 - simulator first run.** 134 cases, all passed on the first run, including the four must-fail cases. A peek at the failures it reports: a 16-page booklet prepared for short-edge flip but printed long-edge reads 1, 15, 3, 13, ... with every back page upside down.

**2026-11-27 - first look at the running page.**
- The page crashed on load: stopping the animation tried to draw before the simulation existed. Fixed.
- In Booklet mode only sheet 1 was visible, because all sheets were drawn on top of each other. Changed: printed sheets now lie side by side, and the first fold step really slides them into a stack (the simulator moves them, and the tear check covers it).
- The final "turn it over" step was seen exactly edge-on half-way through, so the booklet vanished for a moment. Changed: the camera turns slightly while folding.

**2026-11-27 - scripted first-use runs: 14 passed, 2 failed.**

1. *10 pages with a back cover.* The proof said "Ready to print", but the back cover landed on page 10 of 12, with two blank pages after it. Every page was in order and upright, so the simulator was right; the layout rule was wrong for the person. Blank pages used to be added at the end.
   **Change:** the last page you supply stays on the back cover, and blanks go just before it (inside the back cover). Same rule for a mini zine with fewer than 8 pages. Tests added for 3 to 32 pages.
2. *Full-bleed artwork.* The preview drew the art right to the edge of each panel (100%), while the PDF keeps it 5 mm clear of the paper edge (93.3% of the panel). The preview did not match the print.
   **Change:** the preview now draws every page into the exact box the PDF uses (one shared function), and the flat sheet shows the unprintable edge as a hatched strip.

After the changes: 16 of 16 runs pass, and the unit tests grew to 171.

**2026-11-27 - recording the demo at 1600 px wide.** The scripted demo could not turn the page in the reader: at that window size the spread kept its full height and pushed the previous/next arrows below the preview, where they were clipped. The 1440 px runs had not caught it. **Change:** the reader now sizes the spread to the space left above its arrows. A sixth scripted run (reorder and remove pages) was added at the same time.

Screenshots of both failures and their fixes: `assets/before/` and `assets/after/`.

**2026-11-27 - design pass, watching the new demo recording.** In the re-recorded demo the cursor dragged the fold slider back, but the paper stayed folded. The slider never worked by hand: the slider's handler stopped the animation first, and stopping redraws the current step, which put the slider back before its new value was read. The scripted runs only pressed buttons, so none of them touched it. **Change:** the handler reads the slider's value before anything redraws. A check was added to the first run (drag the slider from step 7 back to step 3); the same drag left the paper at step 7 on the previous build. Now 21 of 21 checks pass.
