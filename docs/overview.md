# Overview

## What it is

Halation is a Photoshop panel that reproduces one optical effect of photographic film. A bright light passes through the emulsion, reflects off the back of the film base and returns to expose the emulsion again from behind. The returning light reaches the red-sensitive layer first, so the glow is red to orange. The effect is strongest on film without an anti-halation layer; CineStill 800T is the usual example.

The plugin takes an 8-bit RGB layer, computes how much light would come back at every pixel, and writes the result as a new layer.

## Who it is for

The plugin was written for one retoucher, Ilya, who works on photographs in Photoshop without access to Creative Cloud. He tests each version on real files, and most features of 1.1 and later come from his feedback. Anyone else with Photoshop 24.4 or newer can use it too.

His working conditions shaped the project:

- files are 8-bit sRGB; the frames in his reports are 26 megapixels (6240×4160);
- the plugin must install by copying a folder;
- the result is judged by eye: the project owner rejected the first model because of a cyan fringe that real film does not show, and Ilya compares the look with other tools. Wrong colour at an edge matters more than a missing feature.

## Why not an existing tool

The [research](research/prior-art.md) (in Russian) looked at Photoshop plugins, Resolve, Nuke, and open-source filters. The gaps this project fills:

| Common in other tools | What it causes | Here |
|---|---|---|
| Layers mixed with Screen or Linear Dodge | Light is added in gamma space, not as light | All math in linear light |
| No energy balance | The whole picture shifts to a warm tint | Only light beyond a flat field's own return is added |
| Radius in pixels | The look changes with file size | Radius is a share of the frame |
| 8-bit highlights clipped at 255 | A lamp glows no more than a white wall | Scene-linear mode or a custom curve restores the difference |
| No dither | Banding in smooth glow | Blue-noise dither |

## Goals

- Halation for 8-bit sRGB files, calculated in linear light from a physical model.
- Control over the conversion to linear light: standard sRGB, a custom point curve, or an 8-bit → scene-linear expansion.
- Settings for glow colour, blur, strength and the source of the glow.
- The same look at any resolution, and a preview that matches the result.
- No banding, no seams between processing strips, no dark or cyan fringes.
- Works offline, without Creative Cloud or an Adobe account.

## Non-goals

These were left out on purpose. Ask before adding any of them.

- 16- and 32-bit documents.
- An editable smart filter. The result is a pixel layer; settings are stored in its name instead.
- Other film effects: grain, bloom, colour grading.
- Matching Dehancer. The project owner considers its linearisation incorrect, so it is not a reference.
- Native code or WebAssembly. The plugin stays pure JavaScript.
- Adobe Marketplace.

## What counts as failure

Even if the plugin runs without errors:

- a flat neutral area changes colour;
- bright areas or lamps lose light, or get a cyan edge;
- banding or horizontal seams are visible;
- the look depends on file size, or the preview differs from the result;
- the source layer is modified, or an error leaves something behind in the document;
- Photoshop hangs without progress or a way to cancel.

## A typical session

1. Open a photo, select its pixel layer, open the panel. The panel reads the layer and builds a preview.
2. Pick a built-in look or set the mode, colour, blur and strength.
3. Click a lamp in the preview to check it in the loupe at 1:1.
4. If ordinary bright areas glow too, raise the threshold.
5. Press «Применить» (Apply). A new layer appears above the source.
6. Change a setting and apply again: the previous result is replaced.
7. Later, select the result layer and restore its settings from its name.

## State of the project

Version 1.1.4 was released on 2026-12-02. The core and the Photoshop bridge are covered by automated tests that run in Node against a fake Photoshop. The development machine has no Photoshop, so the real host is checked only by the user. What has not been confirmed there is listed in [decisions.md](decisions.md#not-confirmed-in-photoshop).

## Glossary

| Term | Meaning here |
|---|---|
| Halation, halo, glow | Light that came back from the film base. «Ореол», «свечение» in the panel |
| Code, code value | The 8-bit number of a channel, 0–255 |
| Linear light | A value proportional to the amount of light. Codes are not: 128 is about 22 % of the light of 255 |
| Transfer curve, `LUT_in` | The table of 256 entries that converts a code to linear light |
| Scene-linear | Linear light where highlights may be brighter than white |
| Source | A pixel that emits halo light |
| Source weight, `w` | How much of its light a pixel emits: 0 below the threshold window, 1 above it |
| Excess, `E` | Arriving halo light minus what the pixel would get in a flat field of its own brightness |
| Gain, `a` | Strength of the returned light per channel: slider strength × glow colour |
| Lambda, `λ` | Base radius of the kernel: 0.18 % of the document's long side × blur |
| Base grid | The reduced image on which the wide part of the blur is computed |
| Fine Gaussians | The narrow part of the kernel, computed at full resolution |
| Strip | A band of rows, about 1 megapixel, processed at once |
| Work area | The layer's bounds intersected with the document |
| Result layer | A layer made by the plugin, recognised by its name |
| Token | The machine-readable settings in the result layer's name: `[h1:…]` |
| Look | A built-in preset («образ») |
| Composite | The visible image, as opposed to one layer |
| UXP | Adobe's platform for Photoshop plugins |
| `.ccx` | The plugin package, an ordinary zip |
