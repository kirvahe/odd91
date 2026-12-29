# Changelog

Release notes in Russian and the downloads are on the [releases page](https://github.com/kirvahe/odd91/releases). This file is the English summary. "Output" means the pixels written by «Применить» (Apply).

## 1.1.4 (2026-12-02)

**Why:** on a colour test chart, the saturated red 230,10,10 was treated as a highlight, because the source threshold looked at the brightest channel.

- **Threshold by the mean of the channels.** A pixel's brightness is now `(R+G+B)/3`. 230,10,10 counts as 83; pure yellow, cyan and magenta count as 170. On greyscale images nothing changes.
- **The old measure is still available:** «Считать по: самому яркому» (by the brightest channel). Coloured lamps and neon need it. The built-in look «Только лампы» (Lamps only) keeps it.
- **The hint shows the threshold window:** where the glow starts and where it reaches full strength.
- **More accurate frame preview** for warm lamps and for areas where white and coloured pixels mix.
- **Compatibility:** with the brightest-channel measure the output is bit-identical to 1.1.3. Layers made by 1.1.0–1.1.3 are read back with the old measure. Presets and saved settings with a threshold now use the mean, and the panel says so once.

## 1.1.3 (2026-11-30)

Output is bit-identical to 1.1.2.

- **Panel scrolling.** After 1.1.2 the panel could lose its scroll bar on Windows, which put the diagnostics button out of reach. The panel is now always a scroll container. The cause was never proven.
- **Panel geometry in the diagnostic report**, so the next scrolling problem can be explained from the report.

## 1.1.2 (2026-11-27)

Output is bit-identical to 1.1.1.

- **Hints that never hid.** Seven panel elements were always visible because of CSS rule order.
- **Blur explained in pixels.** The line under the slider says how many pixels hold 50 % and 90 % of the halo light on the open document.
- **Clearer diagnostics:** time spent by Photoshop and by the plugin shown separately, a speed probe before and after each apply, a history of the last five applies.
- An empty white field under «Диагностика» was replaced with plain text.

## 1.1.1 (2026-11-26)

Output differs from 1.1.0 by at most 1 code, in about one value per million.

- **Faster apply with a small blur.** Core time on a synthetic 26 Mpx night scene with threshold 202 and blur ×0.15: 16.8 s → 3.5 s (Node, Apple M2 Pro).
- With a threshold, areas where nothing glows are skipped. The output is the same, bit for bit.
- The progress bar follows the real cost of each stage; the panel scrolls; the report separates Photoshop time from computation time.

## 1.1.0 (2026-11-23)

Built from the first feedback after use in Photoshop.

- **Loupe:** a 1:1 or 2:1 view of part of the frame, computed at full resolution by the same core as the apply.
- **Wider ranges:** blur ×0.01–×4 (was ×0.25–×4), strength 0–400 % (was 0–100 %), with exact number fields.
- **Source threshold and softness.**
- **Presets** for all settings, and built-in looks: CineStill 800T, Vision3 soft, Lamps only.
- **Selection becomes a layer mask** on the result.
- **Settings stored in the layer name;** «Взять настройки из слоя» (Take settings from the layer) restores them.
- Small blur on large frames is now accurate to 3 codes. In 1.0 it was limited by the step of the reduced grid.

## 1.0.0 (2026-11-22)

First release: linear-light halation with three transfer modes (sRGB, custom curve, 8-bit → scene-linear), two methods (no fringe, Proosa), glow colour, blur, strength, preview and one-step undo.
