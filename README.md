# Foldline

**See your zine fold before you print it.**

![Foldline: a printed sheet folding into a mini zine, with the proof list on the right](assets/hero.png)

Making a zine or a small booklet on an ordinary printer goes wrong in the same two ways: pages come out in the wrong order, or upside down, once the paper is folded. Working out which page goes where on the sheet (imposition) and which way the printer turns the paper over is usually done in your head, and every mistake costs paper, ink and a trip back to the printer.

Foldline does that part for you and shows its working. Drop in your pages, pick a format, and the printed sheet folds itself on screen into the finished booklet. A proof list then reads the booklet page by page and tells you whether every page is in order and the right way up. When it is, download a print-ready PDF.

Try it: https://infinite-unknown.github.io/foldline/

## What it does

- **Two formats.** The one-sheet, one-cut 8-page mini zine (single-sided, no staples), and the stapled booklet (saddle stitch), 4 to 32 pages, printed on both sides.
- **A4 and US Letter.**
- **The fold you watch is the check.** The layout and the paper are separate pieces of code. A small paper simulator prints the PDF pages onto virtual paper the way a printer would, folds it step by step as the fold guide says, and reads the result. The 3D preview draws the simulator's own frames, so a wrong layout really folds into a wrong booklet.
- **Printer flip check.** Duplex printers turn the paper over on the short edge or the long edge. Tell Foldline which, and the PDF is prepared for it. Switch on "What if it flips the other way?" to see what a mismatch would do to your booklet.
- **Blank pages in the right place.** When your page count does not fill the sheets, blanks go inside the back cover, so your last page stays on the back.
- **Safe margins.** Artwork is kept 5 mm clear of the paper edge that printers cannot reach, and the preview shows exactly what the PDF prints.
- **Read it.** Flip through the folded booklet spread by spread before printing.
- **Private.** Everything runs in your browser. Nothing is uploaded.

## Run it

Needs Node.js 22 or newer.

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # simulator, layout and PDF tests
npm run build      # static site in dist/
```

Scripted first-use runs against a built copy (needs a Chromium-based browser):

```sh
npm run build
npx vite preview --port 4310 &
CHROME_PATH="/path/to/chrome" npm run e2e
```

No API keys, accounts or environment variables. `.github/workflows/pages.yml` tests, builds and publishes the site to GitHub Pages on every push to `main` or `master`.

## How it works

| File | Job |
|---|---|
| `src/fold/impose.ts` | The layout: which page goes where on each side of each sheet, and where blank pages go |
| `src/fold/paper.ts` | The physical side: what a printer puts on paper (short- or long-edge flip), and the fold steps a person follows |
| `src/fold/sim.ts` | The simulator: rigid panels joined by creases; checks for tearing, flatness and the spine, then reads the booklet |
| `src/stage.ts` | Draws the simulator's frames in CSS 3D |
| `src/pdf.ts` | The print file, drawn from one placement list that the preview also uses |
| `src/sample.ts` | The sample zine, "Keep It Alive", original artwork drawn as SVG |

How it was tested, and what the tests changed: [TESTING.md](TESTING.md).

## Known limits

- Two formats only (mini zine, saddle-stitch booklet). No perfect binding, no French fold, no creep compensation for thick booklets.
- Page images are fitted inside each page (no bleed, no cropping). PDFs cannot be used as input yet; export your pages as PNG or JPG.
- The simulator treats paper as having no thickness and does not check whether paper would pass through paper; it checks tearing, flatness, footprint, spine and page order.
- The flip-edge names follow how most printer dialogs describe landscape duplex printing. Some drivers rotate pages on their own; if in doubt, print one sheet first.
- Tested in Chromium-based browsers. Not tested on a real printer.

## Credits

- [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT) for the PDF.
- [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) (SIL Open Font License 1.1) and [IBM Plex Mono](https://github.com/IBM/plex) (SIL Open Font License 1.1), self-hosted through Fontsource.
- [Vite](https://vite.dev), [TypeScript](https://www.typescriptlang.org) and [Vitest](https://vitest.dev) (MIT) to build and test; [Playwright](https://playwright.dev) (Apache 2.0) for the scripted runs.
- Sample zine artwork and the app icon: original, made for this project.

## Licence

MIT. See [LICENSE](LICENSE).
