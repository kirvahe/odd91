# User guide

For version 1.1.4. The panel is in Russian, so each control is given as «Russian label» with its translation.

- [Install](#install)
- [First run](#first-run)
- [Panel reference](#panel-reference)
- [Recipes](#recipes)
- [Light sources brighter than white](#light-sources-brighter-than-white)
- [Messages and what to do](#messages-and-what-to-do)
- [Reporting a problem](#reporting-a-problem)

## Install

**You need:** Photoshop 24.4 (2023) or newer on macOS or Windows. Creative Cloud is not needed. Documents must be RGB, 8 bits per channel.

1. Download `odd91-halation.zip` from the [latest release](https://github.com/kirvahe/odd91/releases/latest) and unpack it.
2. Close Photoshop.
3. Move the folder `dev.halation.photoshop` into the `Plug-ins` folder of your Photoshop version, so that `manifest.json` ends up here:

   | System | Path |
   |---|---|
   | macOS | `/Applications/Adobe Photoshop <version>/Plug-ins/dev.halation.photoshop/manifest.json` |
   | Windows | `C:\Program Files\Adobe\Adobe Photoshop <version>\Plug-ins\dev.halation.photoshop\manifest.json` |

   The system asks for administrator rights.
4. Start Photoshop and open **Plugins → Halation** (**Плагины → Halation**).

The release also holds `dev.halation.photoshop_PS.ccx`. It is the same folder as a zip: rename it to `.zip` and unpack it.

**Updating.** Close Photoshop and delete the old `dev.halation.photoshop` folder before copying the new one. Two copies with the same ID conflict. Settings and presets are kept in the plugin's own storage, not in this folder, so they should survive an update (not yet confirmed in Photoshop).

**After a major Photoshop update** (for example 2026 → 2027) copy the plugin again: each version has its own `Plug-ins` folder.

**If Halation is missing from the menu,** check that Photoshop was restarted, that `manifest.json` is not one folder too deep, and that Photoshop is 24.4 or newer.

## First run

1. Open a photo and select its pixel layer.
2. Open the panel. It reads the layer and builds a preview, which takes a few seconds on a large file.
3. Adjust the sliders. A quick draft follows your movement; the accurate preview comes shortly after you stop.
4. Click any place in the preview to see it at 1:1 in the loupe.
5. Press «Применить» (Apply). A new layer named `Halation · …` appears above the source. The source is not changed.

Esc cancels. The whole operation is a single step in the History panel. If you apply again, the previous result is replaced.

## Panel reference

### Presets

| Control | Meaning |
|---|---|
| «Пресет» (preset) | Preset list: built-in looks first, your own presets marked with ★ |
| «Загрузить» (load) | Load the selected preset into the panel |
| «Сохранить как…» (save as) | Save all current settings, curve included. Up to 100 presets; saving under an existing name overwrites it |
| «Удалить» (delete) | Delete the selected preset. Built-in looks cannot be deleted |
| «Взять настройки из слоя» (take settings from the layer) | Take the settings from the selected result layer. Appears only when that layer's name carries settings |

Built-in looks. They are starting points chosen by eye, not measurements of the film stocks they are named after.

| Look | Mode | Colour | Blur | Strength | Threshold |
|---|---|---|---|---|---|
| «По умолчанию» (Default) | sRGB | 255,144,39 | ×1 | 30 % | off |
| «CineStill 800T» | scene-linear, Limit 1.05 | 255,96,32 | ×1.6 | 70 % | off |
| «Vision3 — мягко» (Vision3, soft) | scene-linear, Limit 1.10 | 255,144,39 | ×0.6 | 30 % | off |
| «Только лампы» (Lamps only) | scene-linear, Limit 1.02 | 255,120,40 | ×1 | 80 % | 235, softness 20, by the brightest channel |

### «Режим»: how codes become light

| Option | Meaning |
|---|---|
| «sRGB» | The standard curve. 255 is only 4 % brighter than 250, so a white wall glows almost like a lamp |
| «Своя кривая» (custom curve) | Your own curve by points, see [below](#light-sources-brighter-than-white) |
| «8 бит → scene-linear» | Gives highlights the headroom that 8 bits cut off, so near-white areas glow much more than mid-tones. Slider «Limit», 1.01–4: the closer to 1, the more headroom. At 1.10 code 255 is 11 times brighter than scene white, at 1.01 it is 101 times |

### «Метод»: how the glow is added

| Option | Meaning |
|---|---|
| «Без каймы» (no fringe), default | Glow appears only on the dark side of edges. Bright areas and lamps keep their exact values |
| «Proosa» | The formula of hotgluebanjo/halation-dctl. Energy is conserved, so bright edges and small lamps lose some red and get a faint cyan edge. Works best with «8 бит → scene-linear» |

### Curve editor

Visible only in the mode «Своя кривая».

| Control | Meaning |
|---|---|
| Canvas | Click adds a point, drag moves it, double click deletes it. X is the code 0–255, Y is linear light |
| «Точка: X», «Y» | Exact coordinates of the selected point |
| «Ось Y: лин / лог» | Linear or logarithmic vertical axis. Logarithmic shows dark values better |
| «k» and «×k» | Multiply Y of all interior points by k. With k below 1 everything except 255 becomes darker, so 255 becomes relatively brighter |
| «Сброс» (reset) | Back to the sRGB curve |

At most 12 points. The curve must rise everywhere; an edit that breaks this is refused with an explanation.

### «Цвет свечения»: glow colour

The colour of the returned light; default orange 255,144,39. «Палитра…» opens Photoshop's colour picker. «Вручную» (manual) opens hue, saturation and brightness sliders and four ready colours. Only the ratio between channels matters: the brightest channel is always taken as full strength.

### «Размытие» and «Сила»: blur and strength

| Control | Range | Meaning |
|---|---|---|
| «Размытие» (blur) | ×0.01–×4, default ×1 | The size of the halo as a **share of the frame**, not in pixels. The line under the slider converts it to pixels for the open document |
| «Сила» (strength) | 0–400 %, default 30 % | How much light comes back. Up to 100 % the growth is quadratic, which gives fine control at the low end; above 100 % it is linear |

At blur ×1, half of the halo light lies within about 0.45 % of the frame's long side, and 90 % within about 1.6 %. On a 6000-pixel frame that is 27 and 97 pixels.

Above 100 %, thin dark details next to bright areas start to glow as well. Raise the threshold above the background's brightness to avoid it.

### «Источник свечения»: what glows

| Control | Range | Meaning |
|---|---|---|
| «Порог» (threshold) | 0–255, default 0 | Pixels darker than this do not glow. 0 turns the threshold off: everything glows in proportion to its light |
| «Плавность» (softness) | 0–255, default 32 | Width of the soft transition around the threshold |
| «Считать по: сумме каналов» (count by the sum of the channels) | default | The sum is divided by three, so brightness is the mean `(R+G+B)/3`. Saturated colours are not highlights: 230,10,10 is 83 |
| «Считать по: самому яркому» (count by the brightest one) | | Brightness is the brightest channel. Coloured lamps, neon and stop lights glow, and so do saturated objects |

The glow starts at `threshold − softness/2` and reaches full strength at `threshold + softness/2`, but never later than 255. The hint under the switch shows both numbers. The choice of measure matters only when the threshold is above 0.

### Preview

| Control | Meaning |
|---|---|
| «Кадр» / «Лупа» | The whole frame / the loupe, a full-resolution fragment. Click the frame to choose the place |
| «½», «×1», «×2» | Loupe scale. On a Retina screen «½» equals 100 % in Photoshop |
| «До», «После», «Только ореол» | Before, after, halo only |
| «Обновить» (refresh) | Read the layer again |
| «(устарел)» (out of date) | The document changed since the preview was built. Press «Обновить» |

The loupe shows what the apply will give: it uses the same calculation at the same resolution. Only with a very large blur (above about ×3 on a 6000 px frame) can it miss glow from sources far outside the view. The frame view is an approximation built from a copy with a long side of 500 pixels.

### Applying

| Control | Meaning |
|---|---|
| «Заменять прежний результат» (replace the previous result) | On by default: delete the previous Halation layer of the same source in the same history step. Off: put a new one above it |
| «Только в выделении» (only inside the selection) | Visible when there is a selection. The result layer gets a mask made from it |
| «Применить» (apply) | Create the result layer |

If a Halation layer is active when you press Apply, the effect is computed from its source, not from the result.

If the layer is a smart object, text or a group, or has a mask, reduced opacity, a blend mode or clipping, the panel asks what to do: «Применить к слою» (apply to the layer), when it is a pixel layer, or «К видимому изображению» (apply to the visible image). In the second case the result goes on top of all layers. If there is only a warning, for example about the colour profile, the buttons are «Продолжить» (continue) and «Отмена» (cancel).

### Result layer

The layer holds the complete picture in Normal mode, so it can be masked or faded with opacity. Its name shows the settings and ends with a code in brackets, for example:

```
Halation · 8 бит L1.05 · без каймы · сила 70% · ×1.60 · #FF6020 [h1:m=r;o=e;c=FF6020;s=70;b=1.6;L=1.05]
```

Do not edit the part in brackets if you want to restore the settings later. A layer copied by Photoshop ("… copy") is no longer treated as a result.

## Recipes

| Goal | Start here |
|---|---|
| Subtle warm glow on a portrait | Look «Vision3 — мягко», then adjust strength |
| Strong night glow around lamps | Look «CineStill 800T» |
| Glow only on light sources, saturated clothes excluded | «8 бит → scene-linear», threshold 220, softness 100, by the mean of the channels |
| Neon signs, tail lights, coloured bokeh | Look «Только лампы», or any threshold with «самому яркому» |
| A tight rim around small lamps | Blur ×0.1–×0.3 |
| Check for unwanted glow | View «Только ореол» |

**Saturated colours still glow a little?** Pure yellow, cyan and magenta have a mean of 170. They go out completely when the lower end of the window is 170 or higher, for example threshold 220 with softness 100 or less.

**Warm lamps stopped glowing?** Bokeh 255,180,60 has a mean of 165. Lower the threshold or switch to «самому яркому». An 8-bit file has no information that separates a saturated lamp from saturated paint, so this choice is yours.

**How long it takes.** Usually a few seconds. A small blur (below about ×0.35–×0.7, depending on frame size) takes several times longer, because the narrow part of the halo is computed at full resolution. A threshold makes it faster.

## Light sources brighter than white

In an 8-bit file a lamp and a white wall can both be 255. The plugin cannot know which is which, but it can be told that values near 255 are much brighter than they look.

**Quick way:** «8 бит → scene-linear» with the Limit slider.

**Exact way,** for files prepared so that 255 occurs only in light sources:

1. Choose «Своя кривая».
2. Add a point and type X = 254, Y = 0.991102. This is the sRGB value of 254, so the curve keeps its shape.
3. Type 0.0333 into «k» and press «×k». Everything up to 254 becomes 30 times darker while 255 stays, so sources are now about 30 times brighter than white. Sensible range: from 4 (k = 0.25) to 100 (k = 0.01).
4. Switch the Y axis to «лог» to see the whole curve.

**All three channels** of the source must be 255. With this curve a warm lamp 255,250,236 counts as a source only in red, and its glow turns pure red. A red dress with R = 255 also becomes a source.

## Messages and what to do

| Message (start of the Russian text) | Meaning | Action |
|---|---|---|
| «Документ в режиме …, а нужен RGB» | Not an RGB document | Image → Mode → RGB Color |
| «Документ … на канал, а нужно 8 бит» | 16 or 32 bits per channel | Image → Mode → 8 Bits/Channel |
| «Профиль документа …, а не sRGB IEC61966-2.1» | Another colour profile | You can continue; the result is approximate |
| «Photoshop сейчас занят другой операцией» | A transform or dialog is open, or another plugin is working | Finish it and try again |
| «Слой … пуст — нечего обрабатывать» | The layer has no pixels in the document | Select another layer |
| «Выделение не пересекает обрабатываемую область» | The selection is outside the layer | The effect was applied without a mask |
| «Готово …, но … полос(ы) Photoshop не отдал» | Photoshop returned no data for part of the layer | If the layer is not transparent there, undo and apply again |
| «… в версиях 26.5–26.10 … может расти занятая память» | Known memory leak in Photoshop 26.5–26.10 | Restart Photoshop if it slows down |
| «Порог теперь считается по сумме каналов» | Shown once after updating to 1.1.4 | Check settings saved with a threshold; choose «самому яркому» for the old behaviour |

An error or a cancel leaves the document as it was.

## Reporting a problem

1. Do what went wrong, then open «▸ Диагностика» at the bottom of the panel.
2. Press «Скопировать отчёт» (copy the report) and paste the text into a message. «Показать текстом» shows it in the panel.
3. Add the name of the result layer, since it contains all settings, and a screenshot if the picture looks wrong.

The report contains versions, document and layer names, settings, timings and the last error. It contains no image data. Its fields are explained in [architecture.md](architecture.md#the-diagnostic-report).
