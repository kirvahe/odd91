# Architecture

## Layers

```
index.html + styles.css            the panel's markup (Russian)
        │
panel.js                           UI state, events, timers, messages
   │        │         │
   │        │         ├── curve-editor.js, loupe.js, color-utils.js, settings-store.js, diagnostics.js
   │        │
   │   ps-bridge.js                everything that touches Photoshop
   │        │
   └────────┴──► halation-core.js  the calculation, bundled from src/core/
```

Three rules hold the structure together:

1. **The core knows nothing about Photoshop, UXP or Node.** It takes byte arrays and settings and returns byte arrays. The same code runs in the plugin, in the tests and on the demo page.
2. **Only `ps-bridge.js` changes or reads the document.** Every Photoshop object is passed in through `createBridge(deps)`, so tests run it against a fake.
3. **Sliders do not call Photoshop.** Moving a control recomputes from a cached copy. The one exception is the loupe, which reads a larger fragment when the halo grows beyond the cached one.

## Files

### `src/core/`: calculation (CommonJS, bundled into one file)

| File | Responsibility |
|---|---|
| `index.js` | Public API and `VERSION` |
| `settings.js` | Defaults, `normalizeSettings`, slider mappings, glow gains, threshold weights, kernel, `combine` (the reference formula) |
| `transfer.js` | sRGB, the point curve and its validation, table helpers |
| `processor.js` | The two-pass strip processor, fine Gaussians, base level, `processImage` |
| `halo.js` | Blur scheduling on the pyramid, as a generator |
| `pyramid.js` | 2× reduction and enlargement |
| `blur.js` | Separable Gaussian and box filters |
| `preview.js` | The preview cache and its rendering |
| `presets.js` | Built-in looks; settings ↔ layer name token |
| `probe.js` | Fixed workload for the speed probe |
| `bluenoise.js` | Generated noise tile. Do not edit; run `npm run bluenoise` |
| `API.md` | Contract of the public functions |

The three output channels in `pass2` are written out by hand instead of looped, because the loop was measurably slower. Their reference is `combine()` in `settings.js`. The same formula is also written out in the halo-only branch of `pass2` and twice in `renderPreview` (`preview.js`). Change all of them together.

### `src/plugin/`: the panel (plain scripts, loaded in this order)

| File | Global | Responsibility |
|---|---|---|
| `halation-core.js` | `HalationCore` | Built to `build/halation-core.js` and copied into the package. It must not exist in `src/plugin/`: the build refuses it |
| `color-utils.js` | `HalationColor` | HSV, hex, reading the colour picker's answer |
| `settings-store.js` | `HalationSettingsStore` | Settings and presets in `localStorage` |
| `curve-editor.js` | `HalationCurveEditor` | Point curve editor on a canvas |
| `diagnostics.js` | `HalationDiagnostics` | Log and report text |
| `ps-bridge.js` | `HalationBridge` | Photoshop access |
| `loupe.js` | `HalationLoupe` | Loupe geometry and display |
| `panel.js` | `HalationPanel` | Wiring, `PLUGIN_VERSION` |
| `manifest.json` | | Manifest v5: id `dev.halation.photoshop`, one panel, only the clipboard permission |

### Everything else

| Path | Content |
|---|---|
| `demo/index.html` | The core in a browser, with your own pictures or test scenes |
| `test/` | Node tests; `helpers/fake-photoshop.js` imitates the host; `helpers/core-v110`, `core-v111` are frozen old cores for comparison and must not be edited |
| `tools/` | Bundling, packaging, release archive, icons, noise, benchmarks |
| `build/`, `dist/` | Generated, not in git |

## What touches Photoshop, and when

| Trigger | Bridge call | Effect |
|---|---|---|
| Panel shown, «Обновить» | `inspect`, `buildPreview` | Reads the layer, builds the preview cache |
| Click in the frame, a setting changed in loupe mode | `readRegion` | Reads a fragment, only if the needed area is not cached |
| Document or layer event | `watchChanges` → `peek` | Marks the preview stale; reads the active layer's name and the selection |
| «Палитра…» | `pickColor` | Photoshop's colour picker |
| «Применить» | `inspect`, then `apply` | Writes the result |

Start-up runs from the panel's `show` callback, with a 3-second timer as a fallback in case UXP does not call it. The fallback starts the interface only; the preview is then built by «Обновить».

## Apply, step by step

`inspect()` runs first, outside the modal scope. It returns:

- `blocking`: no document, not RGB, not 8 bit, unknown document size. Apply stops.
- `warnings`: another colour profile or none; mask, opacity, fill, blend mode or clipping on the layer; a non-pixel layer; no active layer; a result layer whose source is gone; the leak in Photoshop 26.5–26.10. The panel asks for confirmation.
- `notes`: information only.
- `plans.layer` and `plans.composite`: what to read, where to write, which earlier results to replace. `plans.layer` is missing for non-pixel layers.

If a result layer is active, the plan is made for its source: from the session's own records, or, in a reopened file, the first layer below it that is not a result.

`apply({ plan, settings, … })` then runs inside one `executeAsModal`:

1. `suspendHistory("Halation")`.
2. Read the selection, if a mask is wanted. This comes first so that a failure happens before any heavy work.
3. Delete the previous results named in the plan.
4. In composite mode, hide all result layers so the halo is not applied twice.
5. Speed probe, free memory.
6. **Pass 1**: read strips with `getPixels`, feed `proc.pass1`.
7. **Blur**: step through `proc.blurSteps()`.
8. Create the result layer above the source, or above its topmost earlier result; on top of everything in composite mode.
9. **Pass 2**: read the strips again with `fineRadius` extra rows, `proc.pass2`, write with `putPixels({ replace: false })`.
10. Speed probe. Write the mask.
11. Restore visibility, select the source layer again.
12. `resumeHistory(…, true)`: one history step.

Between strips and blur steps the code yields, reports progress and checks for cancellation.

**Errors.** An exception must leave the modal scope, because this is what makes Photoshop roll the document back. Never swallow one inside. After the scope ends the error is classified as cancelled, busy, nothing to do or failed, and the statistics gathered so far are attached to it.

**Empty strips.** `getPixels` trims transparent margins and may fail on a fully transparent strip. The returned `sourceBounds` decide where the data goes; the rest is treated as alpha 0. An error counts as an empty strip only in layer mode and never for the first or last strip of a layer that lies inside the document, since those are known to hold pixels. If the two passes disagree about a strip, the apply fails.

**`replace: false` matters.** With `true`, the API default, Photoshop clears the layer before each strip and only the last one remains.

## Preview

`createPreviewBuilder` reduces the layer to a copy with a long side of 500 px. For each block and channel it stores the share of pixels at exactly 255, their position inside the block, the mean light of the others, and brightness statistics for the threshold. **None of this depends on any setting**, so all sliders and the curve are recomputed from the cache with `renderPreview`.

| Event | What runs |
|---|---|
| Slider or point is moving | Half-size draft, 100 ms after the last movement |
| Movement stops | Full preview, 300 ms after the last input or 30 ms after the `change` event |

Values of exactly 255 are kept apart because in a curve with a jump at 255 the average of a block says nothing about the lamp inside it.

## Loupe

The loupe reads the visible fragment plus `loupeMargin` pixels around it (at most 1024) and runs `core.processImage` with the document's own long side. To match the apply exactly it uses the base level the apply would choose, and a region whose origin lies on the same block grid, `max(64, 2^level)` pixels.

## Data that outlives a session

These formats are read by later versions. Change them only with a migration.

### Settings object

Defined by `core.DEFAULTS`, validated by `normalizeSettings`, described in [API.md](../src/core/API.md#settings).

### `localStorage`

| Key | Content |
|---|---|
| `dev.halation.photoshop/settings` | `{ schema: 2, savedAt, settings, ui }`. Schema 1 (v1.0) stored blur as a slider position 0–100 and is converted on load |
| `dev.halation.photoshop/presets` | `{ schema: 1, presets: [{ name, settings, savedAt }] }`. At most 100, names up to 60 characters, compared without case |

Settings with a threshold but without `thresholdBy` were saved before 1.1.4. They now count by the mean, and the panel says so once.

### Result layer name

```
Halation · <summary in Russian> [h1:m=r;o=e;c=FF6020;s=50;b=0.2;L=1.05;t=220;f=130;y=a]
```

At most 255 characters, the limit of a Photoshop layer name. The summary is for people; only the token in brackets is parsed.

| Key | Setting | Present |
|---|---|---|
| `m` | Mode: `s` sRGB, `c` curve, `r` scene-linear | always |
| `o` | Method: `e` excess (no fringe), `n` normalised (Proosa) | always |
| `c` | Glow colour, hex | always |
| `s` | Strength, % | always |
| `b` | Blur multiplier | always |
| `L` | Reinhard limit | mode `r` |
| `t`, `f` | Threshold, softness | threshold above 0 |
| `y` | Threshold measure: `a` mean, `x` brightest channel | threshold above 0. If it is missing or unknown, the brightest channel is used, as in 1.1.0–1.1.3 |
| `k` | Curve points `x,y\|x,y…` | mode `c` |
| `r` | Radii per channel | only when they differ from 1 |

If the name would be longer, the curve values are shortened to 5, 4, then 3 digits; then the summary is dropped (`Halation [h1:…]`). The last resort is plain `Halation`, which carries no settings.

`isResultLayerName` accepts exactly `Halation` (v1.0), or `Halation`, an optional ` · summary` and a token it can parse at the very end. A user's own layer called "Halation glow", a renamed result or Photoshop's "… copy" is not a result and is never deleted or hidden.

## The diagnostic report

Users copy it from «Диагностика → Скопировать отчёт». It is in Russian; this is what its lines mean.

| Line starts with | Content |
|---|---|
| «Плагин», «Photoshop» | Plugin and core versions; Photoshop, UXP, OS, language |
| «Панель» | Panel size, content height, scroll position, where the diagnostics button ends. «ниже, чем можно прокрутить» means it cannot be reached |
| «Документ», «Слой» | Size, mode, depth, profile; layer type, bounds, opacity, blend mode, masks |
| «Последнее применение» | Result of the last apply: «успешно» success, «отменено» cancelled, «ошибка» error |
| «Этапы» | Time per stage, in ms, or in seconds from 10 s up: «проход 1» pass 1, «размытие с паузами» blur with pauses, «слой» layer, «проход 2» pass 2, «всего» total |
| «По исполнителю» | The same time divided by who did the work: Photoshop reading and writing, plugin computing. The plugin's parts are «сетка» (pass 1), «размытие» (blur) and «ореол» (pass 2) |
| «Скорость чтения» | Photoshop reading speed in ms per MB, per pass |
| «Расчёт по полосам» | Core time per strip: first, median, maximum |
| «Эталон скорости» | The speed probe before and after. The checksum must be 372855. Compare times only between reports from one machine |
| «Свободная память» | Free memory before and after |
| «Мелкое размытие» | Share of tiles that needed the full-resolution blur. Printed only with a threshold |
| «Имя слоя» | Result layer name, with all settings in the token |
| «История применений» | The last five applies, one line each |
| «Предпросмотр», «Лупа» | The same for the preview and the loupe |
| «Настройки» | All settings as JSON |
| «Последняя ошибка», «Стек» | Last error and its stack |
| «Журнал» | The last 80 log lines |

**Reading a slow apply.** First compare the probe with an earlier report from the same machine: if it is slower too, the machine was busy. Then compare the parts of «По исполнителю». A large pass 2 with a small blur means that the full-resolution part dominates; «Мелкое размытие» shows how much of the frame it covered.
