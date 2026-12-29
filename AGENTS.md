# AGENTS.md

Start here if you are an AI assistant working on this repository or helping someone use the plugin.

## The project in five lines

- **odd91** is a Photoshop UXP panel, "Halation", that adds the red-orange glow of photographic film around bright areas.
- Plain JavaScript, no dependencies, no build step except bundling. 8-bit RGB only.
- The user and tester is Ilya, a retoucher. The panel, the messages and the diagnostic report are in **Russian**; code, comments and current documents are in English.
- Current version: **1.1.4**, released 2026-12-02.
- There is **no Photoshop on the development machine**. Tests use a fake host. Never claim that something works in Photoshop unless the user has confirmed it.

## Read what the task needs

| Task | Read |
|---|---|
| Help someone use the plugin or choose settings | [docs/user-guide.md](docs/user-guide.md) |
| Explain a diagnostic report | [docs/architecture.md, "The diagnostic report"](docs/architecture.md#the-diagnostic-report) |
| Read settings from a layer name | [docs/architecture.md, "Result layer name"](docs/architecture.md#result-layer-name) |
| Change how the glow looks | [docs/algorithm.md](docs/algorithm.md), then [docs/decisions.md](docs/decisions.md) |
| Change the panel or the Photoshop code | [docs/architecture.md](docs/architecture.md), [UXP limits](docs/development.md#limits-of-uxp) |
| Test, build, release | [docs/development.md](docs/development.md) |
| Call the core | [src/core/API.md](src/core/API.md) |

The Russian files under `docs/plans`, `docs/research`, `docs/reviews` and `docs/superpowers` are history. Sections 1–12 of the design document describe the time before v1.0 and are partly outdated: normalised model, strength 0–100, no threshold. If they disagree with the code or with the English documents, the code is right.

## Before you say it is done

```bash
npm test          # must end with "fail 0"
npm run perf      # also, if src/core changed
```

Report the command and its last lines. If you could not run it, say so.

## Rules that must not break

1. **A flat field does not change,** bit for bit, at any strength, threshold or mode.
2. **With the default method bright areas and lamps keep their codes.** The glow is added only on the dark side of an edge. A cyan or dark fringe is a bug.
3. **All light arithmetic is linear.** Round to 8 bits once, at the end.
4. **The result does not depend on strips,** on their height or on the layer's offset.
5. **The source layer is never modified.** One history step per apply; an error or a cancel leaves the document as it was.
6. **Exceptions leave the modal scope.** Do not catch them inside `executeAsModal`; this is how Photoshop knows to roll back. One exception is deliberate and must stay: the strip reader tolerates a `getPixels` error for a strip that may be empty (`tolerancePolicy` in `ps-bridge.js`).
7. **`putPixels` with `replace: false`.** The default erases the previous strips.
8. **The core stays independent** of Photoshop, UXP and Node.
9. **Saved data stays readable:** the `[h1:…]` token in layer names, settings and presets in `localStorage`. Add keys, do not redefine them.
10. **No WebAssembly and no native code:** the project owner's decision. **No new dependencies:** the package is built without a bundler. **No `eval` or `new Function`:** UXP blocks them, and the build fails on them.

## Where to change what

| To change | Edit | And also |
|---|---|---|
| The formula | `combine()` in `src/core/settings.js` | The unrolled copy in `pass2` and the halo view in `src/core/processor.js`; `preview.js` |
| The kernel | `LOBES`, `EXP_FIT`, `LAMBDA_FRACTION` in `settings.js` | Radii in the panel hint follow automatically; numbers in the documents do not. `loupeMargin` assumes that the widest Gaussian is `EXP_FIT[2]` of `LOBES[1]` |
| A setting | `DEFAULTS` and `normalizeSettings` in `settings.js` | Token in `presets.js`, panel controls, storage, `API.md`, user guide |
| A built-in look | `LOOKS` in `src/core/presets.js` | Table in the user guide |
| Text in the panel | `index.html`, `panel.js`, `ps-bridge.js`; also `curve-editor.js`, `settings-store.js`, `diagnostics.js` and `src/core/presets.js` | User guide, `docs/install-ru.md`, `docs/install-guide-ru.html` |
| How Photoshop is read or written | `src/plugin/ps-bridge.js` | `test/helpers/fake-photoshop.js` |

## Traps

- **Test on colour, not only on grey.** On grey the two threshold measures are identical; a real bug hid behind that.
- **The threshold measure does nothing at threshold 0.** There, saturated colours glow in scene-linear mode by design of the model.
- **Blur is a share of the document's long side.** Pass `docLongSide` for crops and fragments, or the halo will have the wrong size.
- **A magenta edge on blue next to white is correct:** it is the red halo of white on blue.
- **`.is-hidden` must stay the last rule in `styles.css`.** A test guards it.
- **`build/` and `dist/` are generated.** Edit `src/`.
- **Do not edit** `src/core/bluenoise.js` or the frozen cores in `test/helpers/`.
- **The core's `VERSION` is not checked by the build.** The version is written in six places, see [Release](docs/development.md#release).
- **Dehancer is not a reference.** Do not tune towards it.
- **Licences.** Ideas from PixelCraft (GPL-3.0), Moder4te and Afterglow (no licence stated) may be used, their code may not. This repository itself has no licence file.

## Style

- `src/core/` and `test/`: modern JavaScript, CommonJS. `tools/`: ES modules.
- `src/plugin/`: plain scripts with `var` and functions, each wrapped to work both as a browser global and as a Node module. `async`/`await` is fine.
- Hot loops use tables, multiplication and preallocated typed arrays; no calls or `Math.pow` inside. Measure with `npm run bench` before and after.
- Comments say why, and name the review or version that led to the code.
- Russian text for the user: short, plain, with the action to take.
- File names: ASCII, kebab-case.

## Open right now

See [open questions](docs/decisions.md#open-questions) and [what is not confirmed in Photoshop](docs/decisions.md#not-confirmed-in-photoshop). Ask Ilya for the full name of the Halation layer and the diagnostic report before guessing: together they contain every setting and the timings.
