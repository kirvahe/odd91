# Decisions

Why the plugin is the way it is. Each entry gives the decision, the reason and what was rejected. "The project owner" is the person who ordered the plugin and decides about it; Ilya is the retoucher who uses and tests it. The full discussion is in the Russian [design document](superpowers/specs/2026-11-21-halation-plugin-design.md); the appendix is named where there is one.

- [Foundations](#foundations)
- [The model](#the-model)
- [Photoshop and the panel](#photoshop-and-the-panel)
- [Considered and not done](#considered-and-not-done)
- [Open questions](#open-questions)
- [Not confirmed in Photoshop](#not-confirmed-in-photoshop)
- [What is expensive to change](#what-is-expensive-to-change)

## Foundations

### 1. Pure JavaScript in one UXP package

**Decision.** Pure JavaScript, no native code and no WebAssembly. Decided by the project owner, 2026-11-21. Doing without npm dependencies and a bundler follows from it, but was not part of that decision.

**Why.** One package works on macOS and Windows without signing, and the calculation can be tested in Node without Photoshop.

**Rejected.** A hybrid C++ plugin: three builds, an Apple signature, an administrator password. WebAssembly: faster, but not pure JavaScript. Photoshop's own filters through `batchPlay`: a custom curve and controlled rounding are impossible, and blending happens in gamma space.

**If this is revisited:** the core is a separate module with a small interface, so it can be replaced alone.

### 2. Installation by copying a folder

**Decision.** The release is a folder for `Plug-ins`, plus the same folder as `.ccx`.

**Why.** Creative Cloud does not work for Ilya, and this way was confirmed to work on his machine on 2026-11-21. The research also describes installation through UXP's `PS.json` registry; it was not pursued because copying the folder already worked.

## The model

### 3. Only the excess is added: no cyan fringe

**Decision.** `O = L + a·max(H − L, 0)` by default. Decided by the project owner, 2026-11-22. Appendix D.

**Why.** The first version used the normalised formula `(L + a·H)/(1 + a)`, common in open-source filters. It keeps flat fields unchanged, but on the bright side of an edge it removes red: the edge of a 230 square became bluish, and the centre of a 255 lamp too. The project owner rejected this, because film shows no such fringe. On film the loss falls on the shoulder of the response curve, which an 8-bit picture does not have.

**Kept.** The normalised formula is available as the method «Proosa».

### 4. Dehancer is not a reference

**Decision.** Do not tune the effect to match Dehancer. Decided by the project owner, 2026-11-21.

**Why.** In the project owner's judgement its conversion to linear light is incorrect. The references are hotgluebanjo/halation-dctl and the Halation gizmo for Nuke. Ilya's own comparison: here the effect builds up smoothly, in Dehancer abruptly.

### 5. An 8-bit → scene-linear mode

**Decision.** A third transfer mode, the inverse Reinhard curve with a limit, default 1.1. Appendix E.

**Why.** Both references assume highlights far above white. In plain sRGB a lamp at 255 has only 1.26 times the light of a wall at 230. The gizmo has an "8-bit?" switch for this. Ilya called this mode the thing that had been missing.

### 6. Blur is a share of the frame

**Decision.** Radius = 0.18 % of the document's long side × multiplier.

**Why.** The same photo at another size must look the same. When a bare multiplier was mistaken for pixels, the panel got a line with the size in pixels (v1.1.2) instead of a change of unit.

**Consequence.** A crop has a smaller long side, so its halo is smaller in pixels than in the full frame.

### 7. Two exponentials, equal radii for all channels

**Decision.** 0.6 core + 0.4 tail at 3.3 times the radius; the same radius for red, green and blue.

**Why.** A single Gaussian has no bright core and no long tail. Smaller green and blue radii (1 / 0.55 / 0.35, as in PixelCraft) were considered, but the justification leaned on Dehancer, and the physical models use one radius or the opposite order. The orange core and red tail already come from the glow colour and from red reaching its maximum first. The core still accepts `radii`.

### 8. Strength is quadratic up to 100 %, linear to 400 %

**Decision.** `a = (p/100)²`, then `p/100`. Appendices E and G.

**Why.** Quadratic growth gives fine control over weak glow. The range above 100 % was requested by Ilya. There the formula changes to `E·(1 + (a−1)·E/H)`; a plain larger `a` warmed film grain and inverted thin dark lines.

### 9. The threshold compares against the blurred weight map

**Decision.** `E = H − L·(K*w)`, not `H − w·L`. Appendix H.

**Why.** With the pixel's own weight, noise around the threshold turned into speckle.

### 10. Brightness for the threshold is the mean of the channels

**Decision.** `(R+G+B)/3` by default since v1.1.4; the brightest channel remains as an option. Appendix L.

**History.** v1.1 was planned with Rec. 709 luminance, but that excluded red light sources. It was released with the brightest channel. On a colour chart Ilya found that a saturated red 230,10,10 was treated as a highlight, and asked for the sum of the channels.

**Why both stay.** By the mean, coloured lamps go dark: warm bokeh 255,180,60 has a mean of 165. In 8 bits a saturated lamp and saturated paint are the same numbers, so the retoucher has to choose.

### 11. Fine Gaussians at full resolution

**Decision.** Gaussians narrower than one pixel of the reduced grid are computed at full resolution. Appendices H and I.

**Why.** Otherwise a blur below ×0.1 on a large frame stopped getting smaller, with errors up to 80 codes at ×0.01. The first implementation was slow (an apply took 22 s on Ilya's 26 Mpx frame), so v1.1.1 rewrote it and skips areas without sources. His next report showed 11.2 s for the whole apply, 7.3 s of it in the second pass; he described the usual time as 6–7 s. In that session everything ran slower than in the first report, including parts that had not changed, and the reason was not found. This is why the diagnostic report has a speed probe since v1.1.2.

### 12. Dither with blue noise, in linear light

**Decision.** One rounding at the end, with a blue-noise tile in document coordinates.

**Why.** Smooth glow in 8 bits shows bands. Blue noise is the least visible kind. Document coordinates make the result independent of strips.

## Photoshop and the panel

### 13. The result is a complete picture in a new Normal layer

**Decision.** Not a separate glow layer in Screen or Linear Dodge.

**Why.** Adding light in linear space cannot be expressed by a blend mode in an 8-bit sRGB document. A complete picture can still be masked or faded with opacity.

### 14. Settings in the layer name

**Decision.** The result layer's name ends with a token that holds every setting. Appendix G.

**Why.** It survives saving, closing and sending the PSD, and needs no extra storage. It also tells the plugin which layers it made.

### 15. The preview reads Photoshop only when asked

**Decision.** The cache is built when the panel is shown and on «Обновить». Document events only mark it stale.

**Why.** Reading a large layer blocks Photoshop for seconds. Automatic rebuilding would interrupt the user's work.

### 16. An exact loupe next to an approximate frame view

**Decision.** The loupe recomputes a fragment at full resolution. Appendix G.

**Why.** Ilya found the small preview unusable for judging the effect. A 500 px copy cannot show a halo of a few pixels.

### 17. The panel is always a scroll container

**Decision.** `.app { overflow-y: scroll }`. Appendix K.

**Why.** After v1.1.2 scrolling disappeared on Photoshop 24.7 on Windows. The probable cause is that UXP does not switch `overflow: auto` to scrolling when content grows after the first layout. **This was not proven**; the report now contains the panel's geometry to find out.

### 18. No text field that is always visible in the diagnostics

**Decision.** Plain text lines; a text field is created only if copying fails. Appendix J.

**Why.** A permanent `<textarea>` stayed white and empty in Photoshop 24.7 on Windows. The cause is unknown.

## Considered and not done

| Idea | Why not now | When to return to it |
|---|---|---|
| Blur in pixels | Resizing would change the look. It would help only with crops | If Ilya confirms that he compares crops with full frames |
| Common expansion of all channels in scene-linear mode | A change of the model; the threshold already covers the reported case | If saturated colours glow for him with threshold 0 |
| Half-resolution grid for medium Gaussians | Saves at most 1.5 s and costs 3–5 codes of accuracy | If reports show that this part dominates |
| Skipping tiles without a halo in all of pass 2 | The gain depends on the photo | The «Мелкое размытие» line will show it |
| Ring around point lights, very wide aura | Outside the first version's scope | On request |
| Smart filter, 16-bit documents | Outside the scope | On request |
| Treating a pixel as a source if any channel is 255 | Raised in appendix E and never decided | If warm lamps glow pure red with a jump curve |

## Open questions

1. **Ilya's settings on his colour chart are not known.** The fix in v1.1.4 was checked on a synthetic copy of the chart, not on his file.
2. **Does he work with threshold 0?** If so, saturated colours still glow in the scene-linear mode, because each channel is expanded separately. The next task would then be a common expansion.

As of 2026-12-29 there are no answers in this repository.

## Not confirmed in Photoshop

The development machine has no Photoshop. The items below are covered by tests against a fake host or in a browser, but nobody has confirmed them in the real one:

- hiding of panel elements by the new CSS rule, and the text view of the report (v1.1.2);
- the mask from a selection (v1.1.0);
- settings and presets surviving a plugin update, when the old folder is deleted;
- discarding temporary visibility changes when the preview reads the visible image.

Confirmed by Ilya's messages and reports: installation without Creative Cloud, preview and apply, the scene-linear mode, the threshold, the diagnostic report.

Seen in his screenshots or notes, though he did not comment on them: a saved preset, the loupe at a place he chose, a scrolled panel after v1.1.3, and the threshold measure switch with its hint and notice (v1.1.4).

## What is expensive to change

| Thing | Why |
|---|---|
| The token in the layer name | It is stored in users' PSD files. Add keys; never change the meaning of an existing one. Old plugin versions ignore keys they do not know |
| Plugin ID `dev.halation.photoshop` | Folder name, storage keys and Photoshop's own records depend on it |
| Storage schema | Presets live only there. A change needs a migration, as from schema 1 to 2 |
| The meaning of a default | Settings saved without a field get the new default. This is why v1.1.4 shows a notice |
| Names in the core's API | The plugin, the demo and the tests use them |

The formulas themselves are cheap to extend, since a new model or mode is one more value of `model` or `mode`. Changing what an existing value does is not: saved layers and presets would give a different picture.
