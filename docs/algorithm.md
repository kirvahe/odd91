# Algorithm

How the plugin turns an 8-bit picture into the same picture with halation. The code is in [`src/core/`](../src/core/); function names are given so that each statement can be checked.

## The pipeline

```
8-bit code
  │  LUT_in: sRGB, custom curve or inverse Reinhard        transfer.js, settings.js
  ▼
linear light L ──► × source weight w ──► × alpha           settings.js: weightTable
  │                       │
  │                       ▼
  │                blur with the kernel K → H = K * (w·L·α)     halo.js, processor.js
  ▼                       │
combine per channel: O = f(L, H) ◄┘                        settings.js: combine
  │  inverse of the same LUT_in, blue-noise dither
  ▼
8-bit code, alpha unchanged
```

All arithmetic is in floating point. Rounding to 8 bits happens once, at the end.

## 1. From codes to linear light

An 8-bit channel has 256 values, so any curve is an exact table of 256 entries, `LUT_in` (`buildLutIn`). The curve always runs from (0, 0) to (255, 1).

**`srgb`**: the standard sRGB curve.

**`curve`**: up to 12 interior points `[code, light]` joined by a monotone cubic spline (PCHIP, Fritsch–Butland tangents). The table must rise strictly in float32; `validateCurve` rejects anything else. The default 10 points follow sRGB within 0.75 %.

**`reinhard`** («8 бит → scene-linear»): the inverse of the Reinhard tone curve, applied after sRGB. It treats the photo as a scene that was compressed to fit into 8 bits, and undoes the compression.

```
Rinv(x) = x·Lim / (Lim − x)              x = sRGB-linear light
LUT_in[c] = Rinv(srgb(c)) / Rinv(1)      so that 255 → 1
```

Before normalisation code 255 stands for `Lim / (Lim − 1)` in scene units, where 1.0 is scene white. At Limit 1.1 scene white falls on code 191, and 255 is 11 times brighter.

| Limit | 255 relative to scene white | 255 relative to 230 |
|---|---|---|
| 1.01 | ×101 | ×27.6 |
| 1.02 | ×51 | ×14.5 |
| 1.05 | ×21 | ×6.5 |
| 1.10 (default) | ×11 | ×3.9 |
| 1.50 | ×3 | ×1.8 |
| 4.00 | ×1.33 | ×1.35 |
| sRGB mode | | ×1.26 |

The last column explains the mode: it decides how much more a lamp glows than a bright wall. The model is homogeneous (scaling all light by a constant scales the result by the same constant), so only the **shape** of the curve matters.

On the way out the same table is inverted, so an unchanged pixel returns to its own code exactly.

## 2. The source weight

Every pixel can emit halo light. A threshold `t` with softness `s` limits this to bright pixels (`weightTable`, `thresholdWindow`):

```
e1 = min(255, t + s/2)
e0 = min(t − s/2, e1)
w  = smoothstep(e0, e1, v)        t = 0 → w = 1 for every pixel
```

`v` is the brightness of the pixel in codes: `(R+G+B)/3` for `thresholdBy: 'mean'` (default), or `max(R,G,B)` for `'max'`. White always has weight 1.

One weight applies to all three channels of a pixel. It is read from a table of 766 entries indexed by the code sum R+G+B; the `'max'` measure reads entry `3·max`.

| Pixel | Mean | Weight by the mean, 202/32 | Weight by the maximum, 202/32 |
|---|---|---|---|
| Saturated red 230,10,10 | 83 | 0 | 1 |
| Pure yellow 255,255,0 | 170 | 0 | 1 |
| Warm bokeh 255,180,60 | 165 | 0 | 1 |
| Warm lamp 255,220,150 | 208 | 0.78 | 1 |
| Grey 210,210,210 | 210 | 0.84 | 0.84 |
| White | 255 | 1 | 1 |

On grey both measures agree. This is why the difference between them is invisible on a black-and-white test.

## 3. The kernel

A sum of two exponentials: a bright core and a long tail (`LOBES`).

```
K(r) = 0.6 · Exp(λ) + 0.4 · Exp(3.3·λ)          integral = 1
λ    = 0.0018 × document long side × blur       pixels
```

Each `exp(−r/λ)` is approximated by three Gaussians (`EXP_FIT`, coefficients from spektrafilm), so the whole kernel is six Gaussians:

| Lobe | Weight | σ / λ |
|---|---|---|
| Core | 0.098 / 0.390 / 0.112 | 0.536 / 1.524 / 2.768 |
| Tail | 0.065 / 0.260 / 0.075 | 1.769 / 5.028 / 9.136 |

`haloRadii` gives the size in practical terms: half of the light lies within 2.51 λ and 90 % within 8.96 λ.

| Document long side | λ at ×1 | 50 % within | 90 % within |
|---|---|---|---|
| 3000 px | 5.4 px | 14 px | 48 px |
| 6000 px | 10.8 px | 27 px | 97 px |
| 6240 px | 11.2 px | 28 px | 101 px |
| 9504 px | 17.1 px | 43 px | 153 px |

Because λ is measured from the **document's** long side, the look does not depend on resolution or on the size of the layer. It does depend on cropping: a crop has a shorter long side and therefore a smaller halo in pixels.

The core supports different radii per channel (`radii`), but the panel does not expose them; all three are 1.

## 4. Combining

Two quantities per channel (`combine`):

```
H = K * (w·L·α)              light arriving from the surroundings and from the pixel itself
E = H − L·(K * (w·α))        the excess over a flat field of the pixel's own brightness
```

`K * (w·α)` is the map of weight times alpha, blurred with the same kernel. Without a threshold the code uses exactly 1, also on a layer with transparency, and `E = H − L`. The blurred map is used, not the pixel's own weight, so noise near the threshold does not turn into speckle.

**Gain.** `a = A(strength) × g`, where `g` is the glow colour converted to linear light and divided by its largest channel. For the default colour `g = (1, 0.279, 0.020)`.

| Strength, % | 10 | 30 | 50 | 70 | 100 | 200 | 400 |
|---|---|---|---|---|---|---|---|
| A | 0.01 | 0.09 | 0.25 | 0.49 | 1 | 2 | 4 |

Up to 100 % `A = (p/100)²`, above it `A = p/100`.

**Method «Без каймы»** (`model: 'excess'`, default):

```
E ≤ 0        O = L
a ≤ 1        O = L + a·E
a > 1        O = L + E·(1 + (a − 1)·E/H)
```

- In a flat field `E = 0`, so nothing changes, whatever the strength.
- On the bright side of an edge `E < 0`, so bright areas and lamps keep their exact codes.
- Glow appears only where more light arrives than a flat field would give, which is the dark side.
- Above 100 % the extra strength grows with the relative excess `E/H`, so film grain is not warmed.

**Method «Proosa»** (`model: 'normalized'`), as in hotgluebanjo/halation-dctl:

```
O = L + a·E / (1 + a)        without a threshold this is (L + a·H) / (1 + a)
```

Energy is conserved, so bright edges and small lamps give away red and get a faint cyan edge.

**Why the default is not the normalised formula.** Normalisation describes exposure on film. On real film the loss on the bright side falls on the shoulder of the film's response and cannot be seen; an 8-bit picture has no shoulder, so the loss shows as a cyan fringe. The excess model is the flat-field calibration plus an ideal shoulder. See [decisions.md](decisions.md#3-only-the-excess-is-added-no-cyan-fringe).

### Worked example

A grey 230 rectangle, 200×100 px, on a background of 40. Strength 100 %, default colour and blur, document long side 3000 px. Values of single pixels; dither can move them by 1 code.

| Method and mode | 3 px outside the edge | 10 px outside | Just inside the edge |
|---|---|---|---|
| No fringe, sRGB | 151, 90, 46 | 116, 71, 43 | 230, 230, 230 |
| No fringe, scene-linear 1.1 | 195, 136, 58 | 166, 109, 50 | 230, 230, 230 |
| Proosa, sRGB | 113, 82, 46 | 88, 66, 43 | 205, 220, 229 |
| Proosa, scene-linear 1.1 | 163, 125, 57 | 134, 99, 50 | 222, 227, 230 |

To reproduce it, run this from the repository root:

```bash
node -e '
const core = require("./src/core");
const W = 400, H = 200, d = new Uint8Array(W * H * 3).fill(40);
for (let y = 50; y < 150; y++) d.fill(230, (y * W + 150) * 3, (y * W + 350) * 3);
for (const model of ["excess", "normalized"]) for (const mode of ["srgb", "reinhard"]) {
  const o = core.processImage(d, W, H, 3, { model, mode, strength: 100 }, { docLongSide: 3000 });
  const at = (x) => [...o.slice((100 * W + x) * 3, (100 * W + x) * 3 + 3)].join(",");
  console.log(model, mode, at(147), at(140), at(151));
}'
```

## 5. Back to 8 bits

`pass2` in `processor.js`:

1. If the light changed by less than 2 % of the distance to the next code, the original code is kept.
2. Otherwise find the code `c` with `LUT_in[c] ≤ O < LUT_in[c+1]` and the fraction between them **in linear light**.
3. Round up when fraction + noise ≥ 1. The dither therefore preserves the average amount of light, not the average code.

The noise is a 64×64 blue-noise tile (void-and-cluster), shifted for each channel. It is indexed by absolute document coordinates, so the result does not depend on how the image is cut into strips.

A pixel with alpha 0 is copied unchanged. Alpha itself is never modified.

## 6. Computing the blur fast

A direct blur with a radius of a hundred pixels at 26 megapixels is far too slow in JavaScript, and a full-size float copy of the picture would not fit into a plugin's memory. So the kernel is split by width (`splitKernel`):

- **Wide Gaussians** are computed on a reduced image, the *base grid*, using a pyramid.
- **Fine Gaussians**, narrower than one pixel of the base grid, are computed at full resolution in the second pass.

**Base grid** (`baseLevelFor`): full resolution up to 1 Mpx; above that, reduced 2×, 4×… until it has at most 6 Mpx. A 6000×4000 frame uses 2×; anything above 24.0 Mpx, such as 26 or 60 Mpx, uses 4×.

**Pass 1.** Strips of about 1 Mpx are converted to light, multiplied by weight and alpha, and averaged into the base grid. Averaging is done in linear light; Photoshop's own reduced copies average codes and lose the energy of small lamps.

**Blur** (`halo.js`). Each Gaussian is computed on the coarsest pyramid level where its σ is still at least 1.25 px. Reduction uses the filter [1,3,3,1]/8, which keeps the centre of a point source exactly in place. Every trip down and up the pyramid adds a small known blur; it is subtracted from σ in advance. The blur is a generator, so the caller can report progress and cancel between steps.

**Pass 2.** The strips are read again. The halo field is enlarged bilinearly, the fine Gaussians are added, and the formulas of sections 4 and 5 are applied. Fine Gaussians need `fineRadius` extra rows above and below each strip. With a threshold, tiles of 16 columns whose neighbourhood has no source are skipped; the result there is exactly zero anyway.

The largest arrays are the base grid and the strips. Both are capped. At ×1 without a threshold the core needs about 210–220 MB for 24 and for 60 Mpx alike. A threshold adds a second base grid and a small blur adds work buffers: up to about 390 MB was measured on a 24 Mpx frame (×0.15, threshold 202/32) and 250 MB on 60 Mpx.

## 7. Accuracy

| Property | Value | Where it is checked |
|---|---|---|
| Flat field of any code | Unchanged, bit for bit | `core.test.js` |
| Strength 0 | Output equals input, bit for bit | `core.test.js` |
| Strip height | No effect on the output | `core.test.js` |
| Layer offset | The halo does not change. The dither follows document coordinates, so single values move by at most 1 code, or not at all when the shift is a multiple of 64 px | `core.test.js` (64 px shifts) |
| Small blur on large frames, ×0.01–×1 | 3 codes from the exact kernel measured, 4 allowed | `core-v11.test.js` (×0.01–×0.25), `core-v111.test.js` (4× base grid) |
| Centre of a point lamp's halo | Within 0.25 px of the lamp; 0.5 px on a reduced base grid | `core.test.js` |
| Same scene at 512 and 2048 px | Within 5 % of the halo peak | `core.test.js` |

The **loupe** equals the apply as long as its margin is not capped. It reads 3.5 σ of the widest Gaussian around the view, at most 1024 px. When the long side × blur exceeds about 17 800 (×3 on a 6000 px frame, ×1.9 on 9504 px), glow from sources farther than 1024 px is missing; up to 4 codes were measured at ×4.

The **frame preview** is an approximation computed from a 500 px copy. With a threshold it usually differs from the apply by a few codes. On the test scenes that mix white, coloured and dark pixels inside one block the largest difference is 14 codes (20 allowed, `core-v114.test.js`). Stronger settings can give more: a one-pixel checkerboard of 255,200,200 and 255,0,0, 400×300 px on a dark 2000×1500 frame, gave 30 codes (scene-linear 1.05, strength 100 %, default colour and blur, threshold 202/20 by the mean). No test holds this case.

## 8. What the model leaves out

- **The ring around point lights.** On real film a point source gives a ring caused by total internal reflection. Here it is a smooth core and tail.
- **Very wide glow** ("aura") of films without an anti-halation layer.
- **Interaction between channels.** Each channel glows with its own light, so a blue lamp gives almost no red halo. This is intended.
- **Common expansion of the channels.** In the scene-linear mode each channel is expanded separately, so any channel at 255 gets the headroom of a white lamp. With threshold 0 saturated colours therefore glow strongly. See the [open questions](decisions.md#open-questions).
- **Light from outside the layer.** Edges repeat the last pixel.

## Sources

- [hotgluebanjo/halation-dctl](https://github.com/hotgluebanjo/halation-dctl): the normalised formula and the exponential kernel.
- [Halation gizmo for Nuke](https://www.nukepedia.com/tools/gizmos/filter/halation/): the idea of an 8-bit mode with a Reinhard limit of 1.1. Its code was not available; only the interface was studied.
- [spektrafilm](https://github.com/andreavolpato/spektrafilm): the Gaussian coefficients for the exponential.
- Measurements at ENS Louis-Lumière: halation is additive and linear in exposure. Referenced in the [research notes](research/prior-art.md) (in Russian).
