'use strict';
// v1.1.4: the source threshold counts by the mean of the channels (R+G+B)/3 by default; the
// brightest channel (v1.1.0-1.1.3) stays as thresholdBy 'max'. Ilya: a saturated red 230,10,10
// is not a highlight and must not glow.

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../src/core');
const { assertSameBytes, asMax } = require('./helpers/bytes');

const S = core._internal.settings;

// The v1.1.3 table by code (smoothstep on max(R, G, B)), for the bit-for-bit check.
function oldTable(t, s) {
  const tab = new Float32Array(256);
  const e1 = Math.min(255, t + s / 2);
  const e0 = Math.min(t - s / 2, e1);
  for (let c = 0; c < 256; c++) {
    let w;
    if (e1 - e0 < 1e-9) w = c >= t ? 1 : 0;
    else {
      const x = Math.min(1, Math.max(0, (c - e0) / (e1 - e0)));
      w = x * x * (3 - 2 * x);
    }
    tab[c] = w;
  }
  return tab;
}

test('weight table: entry 3c is the v1.1.3 weight of code c; grey weighs the same by both measures', () => {
  for (const [t, s] of [[1, 0], [85, 0], [128, 64], [202, 32], [220, 130], [235, 20], [250, 40], [255, 0], [120.5, 33.3]]) {
    const tab = S.weightTable({ threshold: t, softness: s });
    const old = oldTable(t, s);
    assert.equal(tab.length, 766);
    for (let c = 0; c < 256; c++) assert.equal(tab[3 * c], old[c], `t=${t} s=${s} code ${c}`);
    const mean = S.physics({ threshold: t, softness: s });
    const max = S.physics({ threshold: t, softness: s, thresholdBy: 'max' });
    for (let c = 0; c < 256; c++) assert.equal(S.pixelWeight(mean, c, c, c), S.pixelWeight(max, c, c, c), `grey ${c}`);
    assert.equal(S.pixelWeight(mean, 255, 255, 255), 1, 'white always emits');
  }
});

test('weight: Ilya\'s red 230,10,10 does not emit by the mean; the window decides the secondaries', () => {
  const ilya = S.physics({ threshold: 220, softness: 130 });
  assert.equal(S.pixelWeight(ilya, 230, 10, 10), 0);
  assert.equal(S.pixelWeight(ilya, 255, 0, 0), 0);
  // window 155..255: yellow, cyan, magenta (mean 170) keep a little weight
  const y = S.pixelWeight(ilya, 255, 255, 0);
  assert.ok(y > 0.05 && y < 0.07, 'yellow ' + y);
  assert.deepEqual(S.thresholdWindow({ threshold: 220, softness: 130 }), { e0: 155, e1: 255 });
  // with the lower edge at 170 or above they do not emit at all
  const tight = S.physics({ threshold: 220, softness: 100 });
  assert.equal(S.pixelWeight(tight, 255, 255, 0), 0);
  assert.equal(S.pixelWeight(tight, 0, 255, 255), 0);
  assert.equal(S.pixelWeight(tight, 255, 0, 255), 0);
  // by the brightest channel every saturated primary emits fully
  const max = S.physics({ threshold: 220, softness: 130, thresholdBy: 'max' });
  assert.equal(S.pixelWeight(max, 255, 0, 0), 1);
  // fractional sums for preview blocks: interpolated and clamped
  assert.equal(S.sumWeight(ilya, 765), 1);
  assert.equal(S.sumWeight(ilya, 2000), 1);
  assert.equal(S.sumWeight(ilya, -5), 0);
  assert.equal(S.sumWeight(S.physics({}), 100), 1, 'threshold off: weight 1');
});

function frame(w, h, bg) {
  const d = new Uint8Array(w * h * 3).fill(bg);
  return d;
}
function rect(d, w, x0, y0, x1, y1, rgb) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const p = (y * w + x) * 3;
    d[p] = rgb[0]; d[p + 1] = rgb[1]; d[p + 2] = rgb[2];
  }
}

test('apply: a saturated red square does not glow by the mean, glows by the brightest channel; white glows in both', () => {
  const w = 320;
  const h = 120;
  const d = frame(w, h, 10);
  rect(d, w, 30, 30, 90, 90, [230, 10, 10]);
  rect(d, w, 200, 30, 260, 90, [255, 255, 255]);
  const s = { strength: 100, blurMul: 2, threshold: 200, softness: 30 };
  const o = { docLongSide: 2000 };
  const mean = core.processImage(d, w, h, 3, s, o);
  const max = core.processImage(d, w, h, 3, asMax(s), o);
  // the same frame without the red square: outside it, a source of weight 0 changes nothing
  const noRed = frame(w, h, 10);
  rect(noRed, w, 200, 30, 260, 90, [255, 255, 255]);
  const ref = core.processImage(noRed, w, h, 3, s, o);
  const at = (img, x, y) => img[(y * w + x) * 3];
  for (const [x, y] of [[60, 25], [25, 60], [95, 60]]) assert.equal(at(mean, x, y), at(ref, x, y), `mean: no glow from the red square at ${x},${y}`);
  assert.ok(at(max, 60, 25) > at(ref, 60, 25) + 10, 'max: the red square glows');
  assert.ok(at(mean, 230, 25) > 20 && at(max, 230, 25) > 20, 'white glows in both');
});

test('apply: on a grey frame the two measures give the same bytes (the old black-and-white result)', () => {
  const w = 400;
  const h = 260;
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = (y * w + x) * 4;
    const v = (x * 7 + y * 3) % 256;
    const lamp = (x % 61 < 5 && y % 47 < 5) ? 255 : v;
    d[p] = d[p + 1] = d[p + 2] = lamp;
    d[p + 3] = 128 + ((x + y) % 128);
  }
  for (const s of [{ strength: 100, blurMul: 0.15, threshold: 202, softness: 32 }, { strength: 300, blurMul: 1, threshold: 120, softness: 0, mode: 'reinhard', reinhardLimit: 1.05 }]) {
    for (const comps of [3, 4]) {
      const src = comps === 4 ? d : d.filter((_, i) => i % 4 !== 3);
      const o = { docLongSide: 6240, baseLevel: 2 };
      assertSameBytes(core.processImage(src, w, h, comps, s, o), core.processImage(src, w, h, comps, asMax(s), o), JSON.stringify(s) + ' comps ' + comps);
    }
  }
});

// Frame preview against the full result in one block next to a uniform lamp (review С2).
function previewVsFull(colour, settings, draft) {
  const W = 900;
  const H = 600;
  const d = frame(W, H, 40);
  rect(d, W, 420, 270, 480, 330, colour);
  const full = core.processImage(d, W, H, 3, settings, { docLongSide: W });
  const b = core.createPreviewBuilder({ width: W, height: H, maxLongSide: 300 });
  b.push(d, 3, 0, H);
  const proxy = b.finish();
  const pv = core.renderPreview(proxy, settings, 'after', { docLongSide: W, draft });
  const blk = W / pv.width;
  const bx = Math.floor((480 + 12) / blk);
  const by = Math.floor(300 / blk);
  const fl = [0, 0, 0];
  for (let y = by * blk; y < (by + 1) * blk; y++) for (let x = bx * blk; x < (bx + 1) * blk; x++) for (let c = 0; c < 3; c++) fl[c] += full[(y * W + x) * 3 + c] / (blk * blk);
  return { preview: [0, 1, 2].map((c) => pv.data[(by * pv.width + bx) * 3 + c]), full: fl.map(Math.round) };
}

test('preview with a threshold matches the full result next to white, warm and saturated lamps (both measures)', () => {
  const look = { model: 'excess', mode: 'reinhard', reinhardLimit: 1.02, color: [255, 120, 40], blurMul: 1, strength: 80 };
  const lamps = [[255, 255, 255], [255, 240, 200], [255, 220, 150], [255, 0, 0], [255, 255, 0], [250, 225, 205]];
  for (const by of ['mean', 'max']) {
    for (const [t, s] of [[235, 20], [202, 32], [220, 130]]) {
      const st = Object.assign({}, look, { threshold: t, softness: s, thresholdBy: by });
      for (const lamp of lamps) {
        const r = previewVsFull(lamp, st, false);
        for (let c = 0; c < 3; c++) assert.ok(Math.abs(r.preview[c] - r.full[c]) <= 2, `${by} ${t}/${s} lamp ${lamp}: preview ${r.preview} full ${r.full}`);
      }
    }
  }
  // the clipped red block does not glow in the frame by the mean (v1.1.3 gave it white's weight)
  const red = previewVsFull([255, 0, 0], Object.assign({}, look, { threshold: 202, softness: 32 }), false);
  assert.deepEqual(red.preview, [40, 40, 40]);
  // the draft (half-size cache) keeps the per-channel sums
  for (const lamp of [[255, 240, 200], [255, 0, 0]]) {
    const r = previewVsFull(lamp, Object.assign({}, look, { threshold: 202, softness: 32 }), true);
    for (let c = 0; c < 3; c++) assert.ok(Math.abs(r.preview[c] - r.full[c]) <= 6, `draft lamp ${lamp}: preview ${r.preview} full ${r.full}`);
  }
});

test('layer token: y= records the measure; old tokens with a threshold read as the brightest channel', () => {
  const base = { mode: 'srgb', strength: 50, blurMul: 0.2, threshold: 220, softness: 130 };
  const tMean = core.settingsToToken(base);
  assert.match(tMean, /;y=a/);
  assert.equal(core.settingsFromToken(tMean).thresholdBy, 'mean');
  const tMax = core.settingsToToken(asMax(base));
  assert.match(tMax, /;y=x/);
  assert.equal(core.settingsFromToken(tMax).thresholdBy, 'max');
  // no threshold: no y=, nothing to record
  assert.doesNotMatch(core.settingsToToken({ mode: 'srgb', strength: 50 }), /y=/);
  // a v1.1.0-1.1.3 token: t= without y= -> max, and writing it again records y=x
  const old = 'h1:m=s;o=e;c=FF6020;s=50;b=0.2;t=220;f=130';
  const read = core.settingsFromToken(old);
  assert.equal(read.thresholdBy, 'max');
  assert.match(core.settingsToToken(read), /;y=x/);
  // an unknown value from a later version: as before v1.1.4
  assert.equal(core.settingsFromToken(old + ';y=q').thresholdBy, 'max');
  // the summary marks both measures; a layer without a mark is older
  assert.match(core.describeSettings(base), /порог Σ 220\/130/);
  assert.match(core.describeSettings(asMax(base)), /порог max 220\/130/);
  assert.match(core.layerNameFor(base), /порог Σ 220\/130.*y=a/);
});

test('looks: every look with a threshold states its measure; «Только лампы» keeps the brightest channel', () => {
  for (const l of core.LOOKS) {
    if (l.settings.threshold > 0) assert.ok(l.settings.thresholdBy === 'mean' || l.settings.thresholdBy === 'max', l.id);
  }
  const lamps = core.LOOKS.find((l) => l.id === 'lamps-only');
  assert.equal(core.normalizeSettings(lamps.settings).thresholdBy, 'max');
  assert.equal(core.normalizeSettings({}).thresholdBy, 'mean');
  assert.equal(core.normalizeSettings({ thresholdBy: 'luma' }).thresholdBy, 'mean');
});

// Whole-frame comparison of the frame preview with the full result composited the same way
// (code review С1, М6): mixed blocks, a thin white core, alpha.
const LIN = core._internal.transfer.SRGB_LUT;
const ENC = (v) => core._internal.transfer.linearToSrgb(v) * 255;
function mixedScene(W, H, comps, lamp, o) {
  const d = new Uint8Array(W * H * comps);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = (y * W + x) * comps;
    d[p] = d[p + 1] = d[p + 2] = 40;
    if (comps === 4) d[p + 3] = 255;
    if (x < o.x0 || x >= o.x1 || y < o.y0 || y >= o.y1) continue;
    let c = lamp;
    if (o.checker && ((x + y) & 1)) c = o.checker;
    if (o.core && y >= o.core[0] && y < o.core[1]) c = [255, 255, 255];
    if (o.dot && Math.abs(x - (o.x0 + o.x1) / 2) < o.dot && Math.abs(y - (o.y0 + o.y1) / 2) < o.dot) c = [255, 255, 255];
    d[p] = c[0]; d[p + 1] = c[1]; d[p + 2] = c[2];
    if (comps === 4) d[p + 3] = o.alpha != null ? o.alpha : 255;
  }
  return d;
}
function frameDiff(d, W, H, comps, st) {
  const full = core.processImage(d, W, H, comps, st, { docLongSide: W });
  const b = core.createPreviewBuilder({ width: W, height: H, maxLongSide: 300 });
  b.push(d, comps, 0, H);
  const pv = core.renderPreview(b.finish(), st, 'after', { docLongSide: W });
  const blk = Math.ceil(W / pv.width);
  let max = 0;
  for (let by = 0; by < pv.height; by++) for (let bx = 0; bx < pv.width; bx++) {
    const acc = [0, 0, 0];
    let cnt = 0;
    for (let y = by * blk; y < Math.min(H, (by + 1) * blk); y++) for (let x = bx * blk; x < Math.min(W, (bx + 1) * blk); x++) {
      const p = (y * W + x) * comps;
      const a = comps === 4 ? d[p + 3] / 255 : 1;
      for (let c = 0; c < 3; c++) acc[c] += LIN[Math.round(full[p + c] * a + 128 * (1 - a))];
      cnt++;
    }
    for (let c = 0; c < 3; c++) max = Math.max(max, Math.abs(ENC(acc[c] / cnt) - pv.data[(by * pv.width + bx) * 3 + c]));
  }
  return max;
}

test('preview by the mean: mixed blocks keep their glow (white core in a neon tube, checkers, bokeh with a white centre, alpha)', () => {
  const look = { model: 'excess', mode: 'reinhard', reinhardLimit: 1.02, color: [255, 120, 40], blurMul: 1, strength: 80 };
  const scenes = [
    ['neon tube with a 2 px white core', 3, [255, 40, 40], { x0: 400, y0: 290, x1: 520, y1: 302, core: [295, 297] }],
    ['checker white / red', 3, [255, 255, 255], { x0: 421, y0: 271, x1: 479, y1: 333, checker: [255, 0, 0] }],
    ['checker 255,200,200 / red', 3, [255, 200, 200], { x0: 421, y0: 271, x1: 479, y1: 333, checker: [255, 0, 0] }],
    ['warm bokeh with a white centre', 3, [255, 180, 60], { x0: 440, y0: 280, x1: 464, y1: 304, dot: 3 }],
    ['warm lamp, alpha 128', 4, [255, 220, 150], { x0: 421, y0: 271, x1: 479, y1: 333, alpha: 128 }],
  ];
  for (const [t, s] of [[202, 32], [220, 130]]) {
    const st = Object.assign({}, look, { threshold: t, softness: s });
    for (const [name, comps, lamp, o] of scenes) {
      const diff = frameDiff(mixedScene(900, 600, comps, lamp, o), 900, 600, comps, st);
      // before the white share and the spread: 166 codes for the tube, 190 for the checkers
      assert.ok(diff <= 20, `${t}/${s} ${name}: preview differs from the result by ${diff.toFixed(1)} codes`);
    }
  }
});

test('downscaleProxy: on an opaque frame the threshold sums equal a proxy built at half size', () => {
  const W = 400;
  const H = 240;
  let a = 5;
  const rnd = () => { a = (a * 1103515245 + 12345) >>> 0; return a / 4294967296; };
  const d = new Uint8Array(W * H * 3);
  for (let i = 0; i < d.length; i += 3) {
    const kind = rnd();
    for (let c = 0; c < 3; c++) d[i + c] = kind < 0.15 ? 255 : rnd() < 0.3 ? 255 : (256 * rnd()) | 0;
  }
  const mk = (m) => { const b = core.createPreviewBuilder({ width: W, height: H, maxLongSide: m }); b.push(d, 3, 0, H); return b.finish(); };
  const p2 = mk(200);
  const p4 = mk(100);
  const ds = require('../src/core/preview').downscaleProxy(p2);
  assert.equal(ds.width, p4.width);
  assert.equal(ds.height, p4.height);
  for (const k of ['f255', 'fWhite', 'sum255', 'sum255Sd', 'sumRest', 'sumRestSd', 'maxRest', 'maxRestSd']) {
    let mx = 0;
    for (let i = 0; i < p4[k].length; i++) mx = Math.max(mx, Math.abs(p4[k][i] - ds[k][i]));
    assert.ok(mx < 1e-2, `${k}: max difference ${mx}`);
  }
});
