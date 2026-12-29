# odd91: Halation for Photoshop

[Русская версия](README.ru.md)

A Photoshop plugin that adds film halation: the red-orange glow around bright areas that appears when light passes through the emulsion, reflects off the back of the film and exposes the red-sensitive layer a second time.

- **Physics first.** The glow is computed in linear light and rounded to 8 bits once, at the very end, with blue-noise dither, so there is no banding.
- **Nothing is damaged.** The result is a new layer; the source layer is never modified. One history step, cancel with Esc.
- **No halo tint on flat areas.** An evenly lit field keeps its exact code values; the glow appears only on the dark side of an edge.
- **Resolution independent.** The blur is a share of the frame, so 12 and 60 megapixel versions of a photo look the same.
- **No Creative Cloud needed.** Unpack a folder into `Plug-ins` and restart Photoshop.

| | |
|---|---|
| Current version | 1.1.4 (2026-12-02), see [CHANGELOG.md](CHANGELOG.md) |
| Download | [latest release](https://github.com/kirvahe/odd91/releases/latest), file `odd91-halation.zip` |
| Needs | Photoshop 24.4 (2023) or newer, macOS or Windows; an RGB document, 8 bits per channel, ideally sRGB |
| Built with | UXP, plain JavaScript, no native code, no npm dependencies |
| Panel language | Russian. Every label is translated in the [user guide](docs/user-guide.md) |

## Install in one minute

1. Download `odd91-halation.zip` from the latest release and unpack it.
2. Close Photoshop. Delete the old `dev.halation.photoshop` folder if you are updating.
3. Move the folder `dev.halation.photoshop` into the `Plug-ins` folder of your Photoshop version.
4. Start Photoshop and open **Plugins → Halation** (**Плагины → Halation**).

Exact paths and troubleshooting: [user guide](docs/user-guide.md#install). An illustrated guide in Russian is inside the archive (`install-guide-ru.html`).

## Documentation

| If you want to | Read |
|---|---|
| Use the plugin, understand each control | [docs/user-guide.md](docs/user-guide.md) |
| Know what it is for, who uses it and what the words mean | [docs/overview.md](docs/overview.md) |
| Understand the math, with numbers | [docs/algorithm.md](docs/algorithm.md) |
| Find your way around the code | [docs/architecture.md](docs/architecture.md) |
| Know why it is built this way, and what was rejected | [docs/decisions.md](docs/decisions.md) |
| Build, test and release | [docs/development.md](docs/development.md) |
| Call the core from code | [src/core/API.md](src/core/API.md) |
| Work on this repository as an AI assistant | [AGENTS.md](AGENTS.md) |

[docs/README.md](docs/README.md) lists everything, including the older design notes and reviews in Russian.

## The model in four lines

```
L  linear light of the pixel          K  halo kernel: two exponentials, a core and a long tail
w  source weight, 1 with no threshold H = K * (w·L)     light arriving at the pixel
E = H − L·(K * w)                     light beyond what a flat field returns to itself
O = L + a·max(E, 0)                   output, per channel; a = strength × glow colour
```

## Quick start for developers

```bash
npm test             # core, Photoshop bridge (on a fake Photoshop) and build tests
npm run build        # dist/dev.halation.photoshop/ and the .ccx package
npm run bundle       # core bundle for the browser demo (demo/index.html)
```

Node 21 or newer. There is nothing to install.
