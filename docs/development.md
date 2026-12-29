# Development

## Setup

Node 21 or newer. There are no dependencies, so there is no `npm install`. `npm run release` needs `zip` and `unzip`; `npm run build` has its own zip writer. Without `unzip` two build tests are skipped, and on a fresh clone two more fail until `npm run bundle` has been run once.

```bash
git clone https://github.com/kirvahe/odd91.git
cd odd91
npm test
```

## Commands

| Command | What it does |
|---|---|
| `npm test` | All tests, about 25 seconds. Must end with `fail 0`. Rewrites `build/halation-core.js` and leaves `halation-*` folders in the system's temp directory |
| `npm run bundle` | `src/core/*.js` → `build/halation-core.js` |
| `npm run build` | Bundle, copy, validate, pack: `dist/dev.halation.photoshop/` and `dist/dev.halation.photoshop_PS.ccx` |
| `npm run release` | Build, then `dist/odd91-halation.zip` with the plugin folder and the illustrated guide |
| `npm run bench` | Core speed on 24, 26 and 45 Mpx frames |
| `npm run bench:jitless` | The same without a JIT compiler, the worst case |
| `npm run perf` | Speed regression check with pass/fail limits, about a minute. Run it before a release that touches the core |
| `npm run bluenoise`, `npm run icons` | Regenerate the noise tile and the icons |

To run one test file: `node --test test/loupe.test.js`. The slowest, `core-v114.test.js`, takes about 18 seconds alone.

## Tests

| File | Covers |
|---|---|
| `core.test.js` | Transfer curves, flat fields, kernel energy and shape, resolution independence, dither, strips |
| `core-v11.test.js` | Threshold, wide ranges, halo view, layer name token, looks |
| `core-v111.test.js` | Fine Gaussians against the frozen core 1.1.0 |
| `core-v112.test.js` | Bit-identical output to the frozen core 1.1.1, radii, probe |
| `core-v114.test.js` | Threshold measures, preview on mixed blocks |
| `bridge.test.js` | Inspection, apply, preview, the colour picker's answer, errors and cancel on the fake Photoshop |
| `panel-smoke.test.js` | The whole panel with a small fake DOM |
| `panel-utils.test.js` | Storage of settings and presets, migrations, report text |
| `curve-editor.test.js`, `loupe.test.js` | The editor; loupe equals apply |
| `build.test.js` | Package content, manifest validation, CSS rules that have broken before |

Things to know:

- **Frozen cores.** `test/helpers/core-v110` and `core-v111` are unmodified copies of old versions. They prove that a change did not alter the output. Never edit them. Comparisons use `thresholdBy: 'max'`, the only measure those versions had.
- **Comparing large arrays.** Use `assertSameBytes` from `test/helpers/bytes.js`. `assert.deepEqual` hangs for a long time when large arrays differ.
- **The fake is only as good as our knowledge of Photoshop.** It imitates trimmed bounds, `replace`, rollback, cancellation and layer order. When the real host behaves differently, fix the fake first, watch a test fail, then fix the code.

## Demo page

```bash
npm run bundle
python3 -m http.server
```

Open `http://localhost:8000/demo/`. The page runs the same core on built-in scenes or your own picture. Use it to judge the look; it says nothing about Photoshop.

## Limits of UXP

| Limit | Consequence |
|---|---|
| Canvas draws only basic shapes: no text, images, transforms; `clearRect` and gradients fail on Windows | The curve editor clears with `fillRect` and uses HTML for labels |
| `eval` and `new Function` are blocked | The build rejects a bundle that contains them |
| About 600 MB before Photoshop warns | Strips and a capped base grid; no full-size float buffers |
| A loop without `await` cannot be cancelled and freezes the panel | The bridge yields between strips and blur steps |
| `PhotoshopImageData` must be released | `dispose()` in `finally` for every read and write |
| Photoshop 26.5–26.10 leak memory in `getData()` | A warning in the panel |
| Layout differs from a browser | `overflow: auto` and `textarea` have already failed; keep markup simple |
| Values of `sp-radio-group` and `sp-picker` are reported inconsistently | `radioValue` and `pickerValue` try several sources |

Some older comments say that UXP has no JIT. That was an assumption from another project. Apply times reported from Photoshop show that a JIT is present, so `npm run bench` is the main measurement.

## Making a change

1. Read the matching part of [algorithm.md](algorithm.md) or [architecture.md](architecture.md), and [decisions.md](decisions.md) for the reason behind the current behaviour.
2. Write a failing test, then the change.
3. If the output is meant to stay the same, prove it against a frozen core. If it is meant to change, say so in the changelog.
4. `npm test`. For the core also `npm run perf`.
5. Update the English documents and `CHANGELOG.md`. Labels in the panel are Russian: when one changes, update [user-guide.md](user-guide.md), `docs/install-guide-ru.html` (it ships in the release archive), `docs/install-ru.md` and `README.ru.md`.

## Release

1. Set the version in **six** places: `package.json`, `src/plugin/manifest.json`, `PLUGIN_VERSION` in `src/plugin/panel.js`, `VERSION` in `src/core/index.js`, the expected version in `test/build.test.js`, and the footer of `docs/install-guide-ru.html`. The build checks the first three against each other. Nothing checks the core's version or the footer. Then update the version in `README.md`, `AGENTS.md`, `docs/README.md` and `docs/user-guide.md`.
2. `npm test`, `npm run perf`, then `npm run release`.
3. Commit, tag `vX.Y.Z`, push both.
4. Create the GitHub release with `dist/odd91-halation.zip` and `dist/dev.halation.photoshop_PS.ccx`. Notes are in Russian and say how to update.
5. Check that the archive behind the "latest" link is the one just built.

Keep both file names: the guides point to `odd91-halation.zip`.

## Checklist for a run in Photoshop

For whoever has Photoshop at hand:

- [ ] **Plugins → Halation** opens the panel, and it scrolls to «Диагностика».
- [ ] The preview appears; moving a slider updates it.
- [ ] A click in the preview opens the loupe there, and it matches the applied result at 100 %.
- [ ] Apply creates one layer above the source and one history step. Undo removes it.
- [ ] Esc in the middle of an apply leaves the document unchanged.
- [ ] A second apply replaces the first result.
- [ ] With a selection the result layer has a mask that matches it.
- [ ] No horizontal seams at 100 %.
- [ ] A layer that is smaller than the document or shifted works.
- [ ] A smart object offers «К видимому изображению», and the result is on top.
- [ ] A preset can be saved, loaded and deleted; «Взять настройки из слоя» works after reopening the file.
- [ ] «Считать по» changes the result when the threshold is above 0.
- [ ] «Скопировать отчёт» puts the report on the clipboard.
