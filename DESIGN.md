# Foldline design

## World
Risograph print shop. Warm uncoated paper stock, two spot inks (fluorescent pink and riso blue), ink-black type, faint halftone grain on large surfaces, registration marks and crop marks as the only ornament. Paper has thickness: a soft shadow, and a slightly darker reverse side so folds read.

## Tokens
Colour roles
- `--stock` #F2EDE2: page background (paper stock), with a 3% grain overlay
- `--sheet` #FBF8F1: printed sheet and panels (the hero object)
- `--sheet-back` #E9E2D3: reverse side of paper
- `--ink` #1C1A17: text, icons
- `--ink-2` #57514A: secondary text (7.4:1 on stock)
- `--rule` #D8D0C0: hairlines, dividers
- `--pink` #FF4FA7: primary action fill (ink text on pink 6.9:1), the fold moment, current step
- `--blue` #0068B5: structure: fold lines, proof ticks, links (5.3:1 on stock)
- `--red` #D7372E: problems (upside down, out of order) (4.6:1 on stock)
- Selection: pink at 35%; focus ring 2px blue offset 2px.

Type
- Display and UI: Bricolage Grotesque (variable, OFL). Scale 1.2: 12 / 14 / 16 / 19 / 23 / 28 / 40. Headings 600-700, tracking -0.02em.
- Data (page numbers, measurements, step counts): IBM Plex Mono 400/500 (OFL), tabular.

Shape and depth
- Radius: controls 8px, chips 999px, paper 1px (paper has sharp corners).
- Shadow (paper): `0 1px 1px rgb(28 26 23 / .06), 0 10px 30px -12px rgb(28 26 23 / .28)`.
- Spacing scale (4/8): 4, 8, 12, 16, 24, 32, 48, 64. Gutters 24 desktop, 16 mobile.

## Layout
One screen, three zones:
- Left rail (280): Pages: thumbnails in reading order, drag to reorder, add images, "use the sample zine".
- Centre stage (hero): the sheet, in 3D. Below it: the primary action "Fold it", the step scrubber with plain-language steps (the fold guide).
- Right rail (300): Proof: the simulator's reading of the folded booklet, page by page (in order / upside down / out of place), the printer flip check, and Download PDF.
Header: wordmark, format switch (Mini zine / Booklet), paper size.
At < 900px the rails stack under the stage.

Hero and primary action per state
- Flat: the printed sheet; primary "Fold it".
- Folding: the moving paper; scrubber active.
- Folded: the booklet, then "Read it" flip-through; primary becomes "Download print PDF".

## Motion
- Fold steps: 800 ms each, ease-in-out `cubic-bezier(0.65, 0, 0.35, 1)`, camera follows with a 0.12 smoothing; tilt eases from 0 (top-down, flat) to 36deg while folding, 22deg at rest.
- Cut step: a dashed blue line draws along the slit (clip-path), 500 ms.
- Proof list: rows tick in one after another as the booklet is read (40 ms stagger), only after the fold lands. This is the signature moment: the fold lands, then the pages are counted off 1..N in blue, or flagged in red.
- Page turn in the reader: leaf rotates about the spine, 450 ms ease-in-out.
- Buttons: scale(0.97) on press, 140 ms. Hover only on (hover: hover).
- Reduced motion: folds jump step to step with a 150 ms crossfade; proof rows appear without stagger.
