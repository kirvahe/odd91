'use strict';
// Curve-independent preview cache (design 6.1) and preview rendering with the same halo engine.

const T = require('./transfer');
const S = require('./settings');
const H = require('./halo');
const { NOISE } = require('./bluenoise');

const NDX = [0, 23, 41];
const NDY = [0, 37, 11];
const ALPHA_TAB = new Float32Array(256);
for (let i = 0; i < 256; i++) ALPHA_TAB[i] = i / 255;
const SRGB_AUX = T.lutAux(T.SRGB_LUT);

function createPreviewBuilder(opts) {
  const width = opts.width | 0;
  const height = opts.height | 0;
  const maxLongSide = opts.maxLongSide > 0 ? opts.maxLongSide : 500;
  const block = Math.max(1, Math.ceil(Math.max(width, height) / maxLongSide));
  const pw = Math.ceil(width / block);
  const ph = Math.ceil(height / block);
  const n = pw * ph;
  const c255 = new Float32Array(n * 3);
  const dx255 = new Float32Array(n * 3); // sum of x offsets of 255-pixels from the block centre
  const dy255 = new Float32Array(n * 3);
  const sum = new Float64Array(n * 3);
  // v1.1.4, for the source threshold (settings-independent). The weight is a property of the
  // pixel, but the block is split by channel: a warm lamp 255,220,150 has its red in the 255 part
  // and green/blue in the rest, so each part needs the brightness of its own pixels.
  //  wht   pure white pixels (255,255,255), per block: they always weigh 1, whatever the window,
  //        so a neon tube with a white core keeps its glow (code review С1);
  //  s255/s255q  per channel, the code sum R+G+B of the other pixels where that channel is 255,
  //        and its square;
  //  sRest/sRest2, mRest/mRest2  per channel, the code sum and the brightest code of the pixels
  //        where it is not 255, with their squares: the weight of a mixed block is taken at
  //        mean +- standard deviation (exact for a half-and-half mix of two brightnesses).
  const wht = new Float64Array(n);
  const s255 = new Float64Array(n * 3);
  const s255q = new Float64Array(n * 3);
  const sRest = new Float64Array(n * 3);
  const sRest2 = new Float64Array(n * 3);
  const mRest = new Float64Array(n * 3);
  const mRest2 = new Float64Array(n * 3);
  const cnt = new Float32Array(n);
  const asum = new Float32Array(n);
  let anyAlpha = false;
  const PX = new Int32Array(width);
  const DX = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    PX[x] = Math.floor(x / block);
    DX[x] = x - ((PX[x] + 0.5) * block - 0.5);
  }
  const lut = T.SRGB_LUT;

  return {
    width: pw,
    height: ph,
    block,
    // Every statistic is weighted by the pixel's alpha (the halo source is L * alpha), so a
    // transparent pixel never contributes light, whatever RGB it carries.
    push(data, comps, y0, rows) {
      const hasAlpha = comps === 4;
      for (let ry = 0; ry < rows; ry++) {
        const py = Math.floor((y0 + ry) / block);
        const prow = py * pw;
        const dy = y0 + ry - ((py + 0.5) * block - 0.5);
        let p = ry * width * comps;
        for (let x = 0; x < width; x++) {
          const bi = prow + PX[x];
          const b3 = bi * 3;
          cnt[bi] += 1;
          let a = 1;
          if (hasAlpha) {
            const al = data[p + 3];
            if (al < 255) anyAlpha = true;
            a = ALPHA_TAB[al];
          }
          asum[bi] += a;
          if (a > 0) {
            const v0 = data[p];
            const v1 = data[p + 1];
            const v2 = data[p + 2];
            const dxa = a * DX[x];
            const dya = a * dy;
            const sv = v0 + v1 + v2;
            const mv = v0 > v1 ? (v0 > v2 ? v0 : v2) : v1 > v2 ? v1 : v2;
            const sc = a * sv;
            const sq = sc * sv;
            const mc = a * mv;
            const mq = mc * mv;
            const s5 = sv === 765 ? 0 : sc; // white goes to wht, not to the 255 part's sums
            const q5 = sv === 765 ? 0 : sq;
            if (sv === 765) wht[bi] += a;
            if (v0 === 255) { c255[b3] += a; dx255[b3] += dxa; dy255[b3] += dya; s255[b3] += s5; s255q[b3] += q5; } else { sum[b3] += a * lut[v0]; sRest[b3] += sc; sRest2[b3] += sq; mRest[b3] += mc; mRest2[b3] += mq; }
            if (v1 === 255) { c255[b3 + 1] += a; dx255[b3 + 1] += dxa; dy255[b3 + 1] += dya; s255[b3 + 1] += s5; s255q[b3 + 1] += q5; } else { sum[b3 + 1] += a * lut[v1]; sRest[b3 + 1] += sc; sRest2[b3 + 1] += sq; mRest[b3 + 1] += mc; mRest2[b3 + 1] += mq; }
            if (v2 === 255) { c255[b3 + 2] += a; dx255[b3 + 2] += dxa; dy255[b3 + 2] += dya; s255[b3 + 2] += s5; s255q[b3 + 2] += q5; } else { sum[b3 + 2] += a * lut[v2]; sRest[b3 + 2] += sc; sRest2[b3 + 2] += sq; mRest[b3 + 2] += mc; mRest2[b3 + 2] += mq; }
          }
          p += comps;
        }
      }
    },
    finish() {
      const f255 = new Float32Array(n * 3);
      const mean = new Float32Array(n * 3);
      const off255 = new Float32Array(n * 6); // centroid offset of 255-pixels, proxy px: (ox, oy) per channel
      const before = new Uint8Array(n * 3);
      const fWhite = new Float32Array(n); // share of pure white pixels in the block
      const sum255 = new Float32Array(n * 3); // mean code sum of the non-white 255 part (765 when empty)
      const sum255Sd = new Float32Array(n * 3); // its standard deviation
      const sumRest = new Float32Array(n * 3); // mean code sum of the rest
      const sumRestSd = new Float32Array(n * 3); // its standard deviation
      const maxRest = new Float32Array(n * 3); // mean brightest code of the rest
      const maxRestSd = new Float32Array(n * 3);
      const alpha = anyAlpha ? new Float32Array(n) : null;
      for (let i = 0; i < n; i++) {
        const k = cnt[i] || 1;
        const aw = asum[i]; // total alpha weight of the block
        if (alpha) alpha[i] = aw / k;
        fWhite[i] = aw > 0 ? wht[i] / aw : 0;
        for (let c = 0; c < 3; c++) {
          const j = i * 3 + c;
          const f = aw > 0 ? c255[j] / aw : 0;
          const rest = aw - c255[j];
          const m = rest > 1e-12 ? sum[j] / rest : 0;
          f255[j] = f;
          mean[j] = m;
          const other = c255[j] - wht[i];
          if (other > 1e-12) {
            const m5 = s255[j] / other;
            sum255[j] = m5;
            sum255Sd[j] = Math.sqrt(Math.max(0, s255q[j] / other - m5 * m5));
          } else sum255[j] = 765;
          if (rest > 1e-12) {
            const ms = sRest[j] / rest;
            const mm = mRest[j] / rest;
            sumRest[j] = ms;
            sumRestSd[j] = Math.sqrt(Math.max(0, sRest2[j] / rest - ms * ms));
            maxRest[j] = mm;
            maxRestSd[j] = Math.sqrt(Math.max(0, mRest2[j] / rest - mm * mm));
          }
          if (c255[j] > 0) {
            off255[i * 6 + c * 2] = dx255[j] / c255[j] / block;
            off255[i * 6 + c * 2 + 1] = dy255[j] / c255[j] / block;
          }
          before[j] = Math.round(T.linearToSrgb(f + (1 - f) * m) * 255);
        }
      }
      return { width: pw, height: ph, srcWidth: width, srcHeight: height, block, f255, mean, off255, alpha, before, fWhite, sum255, sum255Sd, sumRest, sumRestSd, maxRest, maxRestSd };
    },
  };
}

// Half-size proxy for the draft preview while a slider is being dragged (about 8x cheaper).
// For an opaque image the statistics combine exactly: f255 and the white share average, the
// rest-mean and the rest's code-sum and brightest-code moments are weighted by (1 - f255), the
// 255 centroid by f255 and the non-white 255 part's code sum by (f255 - white share) (child
// centres sit at +-0.25 parent px). With alpha the children are not weighted by their alpha:
// an approximation of the draft only.
function downscaleProxy(p) {
  const w = p.width;
  const h = p.height;
  const w2 = Math.ceil(w / 2);
  const h2 = Math.ceil(h / 2);
  const n2 = w2 * h2;
  const f255 = new Float32Array(n2 * 3);
  const mean = new Float32Array(n2 * 3);
  const off255 = new Float32Array(n2 * 6);
  const before = new Uint8Array(n2 * 3);
  const fWhite = new Float32Array(n2);
  const sum255 = new Float32Array(n2 * 3);
  const sum255Sd = new Float32Array(n2 * 3);
  const sumRest = new Float32Array(n2 * 3);
  const sumRestSd = new Float32Array(n2 * 3);
  const maxRest = new Float32Array(n2 * 3);
  const maxRestSd = new Float32Array(n2 * 3);
  const alpha = p.alpha ? new Float32Array(n2) : null;
  for (let y2 = 0; y2 < h2; y2++) {
    for (let x2 = 0; x2 < w2; x2++) {
      const o = y2 * w2 + x2;
      let cnt = 0;
      let asum = 0;
      const fs = [0, 0, 0];
      const rest = [0, 0, 0];
      const msum = [0, 0, 0];
      const ox = [0, 0, 0];
      const oy = [0, 0, 0];
      let fw = 0;
      const s5 = [0, 0, 0];
      const w5 = [0, 0, 0];
      const s52 = [0, 0, 0];
      const sr = [0, 0, 0];
      const sr2 = [0, 0, 0];
      const mr = [0, 0, 0];
      const mr2 = [0, 0, 0];
      for (let dy = 0; dy < 2; dy++) {
        const y = 2 * y2 + dy;
        if (y >= h) continue;
        for (let dx = 0; dx < 2; dx++) {
          const x = 2 * x2 + dx;
          if (x >= w) continue;
          const i = y * w + x;
          cnt++;
          if (alpha) asum += p.alpha[i];
          const fwi = p.fWhite[i];
          fw += fwi;
          for (let c = 0; c < 3; c++) {
            const f = p.f255[i * 3 + c];
            fs[c] += f;
            rest[c] += 1 - f;
            msum[c] += (1 - f) * p.mean[i * 3 + c];
            const k = i * 3 + c;
            const fo = Math.max(0, f - fwi); // the non-white 255 part
            s5[c] += fo * p.sum255[k];
            s52[c] += fo * (p.sum255Sd[k] * p.sum255Sd[k] + p.sum255[k] * p.sum255[k]);
            w5[c] += fo;
            const ms = p.sumRest[k];
            const mm = p.maxRest[k];
            sr[c] += (1 - f) * ms;
            sr2[c] += (1 - f) * (p.sumRestSd[k] * p.sumRestSd[k] + ms * ms);
            mr[c] += (1 - f) * mm;
            mr2[c] += (1 - f) * (p.maxRestSd[k] * p.maxRestSd[k] + mm * mm);
            ox[c] += f * ((dx - 0.5) * 0.5 + (p.off255 ? p.off255[i * 6 + c * 2] : 0) / 2);
            oy[c] += f * ((dy - 0.5) * 0.5 + (p.off255 ? p.off255[i * 6 + c * 2 + 1] : 0) / 2);
          }
        }
      }
      if (alpha) alpha[o] = asum / cnt;
      fWhite[o] = fw / cnt;
      for (let c = 0; c < 3; c++) {
        const f = fs[c] / cnt;
        const m = rest[c] > 0 ? msum[c] / rest[c] : 0;
        f255[o * 3 + c] = f;
        mean[o * 3 + c] = m;
        if (w5[c] > 1e-12) {
          const m5 = s5[c] / w5[c];
          sum255[o * 3 + c] = m5;
          sum255Sd[o * 3 + c] = Math.sqrt(Math.max(0, s52[c] / w5[c] - m5 * m5));
        } else sum255[o * 3 + c] = 765;
        if (rest[c] > 0) {
          const ms = sr[c] / rest[c];
          const mm = mr[c] / rest[c];
          sumRest[o * 3 + c] = ms;
          sumRestSd[o * 3 + c] = Math.sqrt(Math.max(0, sr2[c] / rest[c] - ms * ms));
          maxRest[o * 3 + c] = mm;
          maxRestSd[o * 3 + c] = Math.sqrt(Math.max(0, mr2[c] / rest[c] - mm * mm));
        }
        if (fs[c] > 0) {
          off255[o * 6 + c * 2] = ox[c] / fs[c];
          off255[o * 6 + c * 2 + 1] = oy[c] / fs[c];
        }
        before[o * 3 + c] = Math.round(T.linearToSrgb(f + (1 - f) * m) * 255);
      }
    }
  }
  return { width: w2, height: h2, srcWidth: p.srcWidth, srcHeight: p.srcHeight, block: p.block * 2, f255, mean, off255, alpha, before, fWhite, sum255, sum255Sd, sumRest, sumRestSd, maxRest, maxRestSd };
}

// Linear light of the proxy for the current curve: L = f255 + (1 - f255) * LUT_in[code(M)].
// Returns { L, Lrest }: L is the block's mean light for the curve, Lrest the light of its
// non-255 part (needed to display the block as the average of what its pixels would show).
function proxyLinear(proxy, settings, lut) {
  const n = proxy.width * proxy.height * 3;
  const L = new Float32Array(n);
  const Lrest = new Float32Array(n);
  const f = proxy.f255;
  const m = proxy.mean;
  if (settings.mode === 'srgb') {
    for (let i = 0; i < n; i++) {
      Lrest[i] = m[i];
      L[i] = f[i] + (1 - f[i]) * m[i];
    }
    return { L, Lrest };
  }
  const inv = T.srgbInverseTable();
  const N = T.SRGB_INV_N;
  for (let i = 0; i < n; i++) {
    const u = m[i] * N;
    const k = u >= N ? N - 1 : u | 0;
    const code = inv[k] + (u - k) * (inv[k + 1] - inv[k]);
    const ci = code >= 255 ? 254 : code | 0;
    const cf = code - ci;
    const lin = lut[ci] + cf * (lut[ci + 1] - lut[ci]);
    Lrest[i] = lin;
    L[i] = f[i] + (1 - f[i]) * lin;
  }
  return { L, Lrest };
}

// Curve light -> displayed (sRGB-linear) light of the dithered 8-bit output: the output mixes
// codes c and c+1 with probability t in curve light, so its mean display light is the lerp.
function displayLight(lut, R, v) {
  if (v >= 1) return 1;
  if (v <= 0) return 0;
  let lo = 0;
  let hi = 255;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (lut[mid] <= v) lo = mid;
    else hi = mid;
  }
  const t = (v - lut[lo]) * R[lo];
  return T.SRGB_LUT[lo] + t * (T.SRGB_LUT[lo + 1] - T.SRGB_LUT[lo]);
}

// 1D splat weights at proxy offsets (-1, 0, +1) with mean o and variance max(v, bilinear).
// v is the variance of the block box filter, which the averaged (non-255) part already has.
function splatWeights(o, v, out) {
  const a = Math.abs(o);
  if (a * (1 - a) >= v) {
    out[0] = o < 0 ? a : 0;
    out[1] = 1 - a;
    out[2] = o > 0 ? a : 0;
  } else {
    const s2 = v + o * o;
    out[0] = (s2 - o) / 2;
    out[1] = 1 - s2;
    out[2] = (s2 + o) / 2;
  }
}

// Linear value -> 8-bit code through LUT_in with blue-noise dither (binary search; preview only).
function encode(lut, R, v, noise) {
  if (v >= 1) return 255;
  if (v <= 0) return 0;
  let lo = 0;
  let hi = 255;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (lut[mid] <= v) lo = mid;
    else hi = mid;
  }
  return (v - lut[lo]) * R[lo] + noise >= 1 ? lo + 1 : lo;
}

// Weight of a block part from its pixels' mean code sum and its standard deviation: the mean of
// the weights at mean - sd and mean + sd (exact for a half-and-half mix of two brightnesses,
// the plain weight of the mean for a flat part).
function spreadWeight(phys, mu, sd) {
  return sd > 0 ? 0.5 * (S.sumWeight(phys, mu - sd) + S.sumWeight(phys, mu + sd)) : S.sumWeight(phys, mu);
}

// Linear light and halo field of the proxy for the given settings (shared with tests).
function previewFields(proxy, settings, opts) {
  const o = opts || {};
  const w = proxy.width;
  const h = proxy.height;
  const alpha = proxy.alpha;
  const phys = S.physics(settings);
  const s = phys.s;
  const lut = S.buildLutIn(s);
  const aux = T.lutAux(lut);
  const lin = proxyLinear(proxy, s, lut);
  const L = lin.L;
  const n = w * h;
  // Halo source: the 255-part of each block (light sources) is splatted bilinearly at its
  // sub-block centroid, so a small lamp's halo is centred where the lamp really is.
  const src = new Float32Array(n * 3);
  const f = proxy.f255;
  const off = proxy.off255;
  const blk = proxy.block;
  const vBox = (blk * blk - 1) / (12 * blk * blk);
  const wx = [0, 0, 0];
  const wy = [0, 0, 0];
  // Threshold (approximate per block, v1.1.4): each channel's non-255 part gets the weight of its
  // own pixels' brightness (code sum for 'mean', brightest code for 'max'), taken at mean +-
  // standard deviation; its 255 part weighs pure white pixels as white and the others by their
  // code sum the same way (by the brightest code a 255 pixel always weighs as white). The loupe shows the
  // exact per-pixel result.
  const wRest = new Float32Array(n * 3);
  const w255 = new Float32Array(n * 3);
  const wsrc = phys.wTab ? new Float32Array(n * 3) : null;
  const byMax = phys.byMax;
  const wWhite = S.sumWeight(phys, 765); // 1: the window never ends above 255
  for (let i = 0; i < n; i++) {
    const j = i * 3;
    if (!phys.wTab) {
      wRest[j] = wRest[j + 1] = wRest[j + 2] = 1;
      w255[j] = w255[j + 1] = w255[j + 2] = 1;
      continue;
    }
    let v = 0;
    for (let c = 0; c < 3; c++) {
      const k = j + c;
      const mu = byMax ? 3 * proxy.maxRest[k] : proxy.sumRest[k];
      const sd = byMax ? 3 * proxy.maxRestSd[k] : proxy.sumRestSd[k];
      wRest[k] = spreadWeight(phys, mu, sd);
      const fc = f[k];
      if (byMax || !(fc > 0)) w255[k] = wWhite;
      else {
        const fw = Math.min(proxy.fWhite[i], fc);
        w255[k] = (fw * wWhite + (fc - fw) * spreadWeight(phys, proxy.sum255[k], proxy.sum255Sd[k])) / fc;
      }
      v += (1 - fc) * wRest[k] + fc * w255[k];
    }
    // One source-weight map for all channels: the mean of the three per-channel estimates (equal
    // on flat blocks).
    wsrc[j] = wsrc[j + 1] = wsrc[j + 2] = (v / 3) * (alpha ? alpha[i] : 1);
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const al = alpha ? alpha[i] : 1;
      for (let c = 0; c < 3; c++) {
        const j = i * 3 + c;
        const part = f[j] * al * w255[j]; // 255 maps to linear 1 for every curve
        src[j] += (L[j] * al - f[j] * al) * wRest[j];
        if (part === 0) continue;
        splatWeights(off ? off[i * 6 + c * 2] : 0, vBox, wx);
        splatWeights(off ? off[i * 6 + c * 2 + 1] : 0, vBox, wy);
        for (let dy = -1; dy <= 1; dy++) {
          const wyv = wy[dy + 1];
          if (wyv === 0) continue;
          const yy = y + dy < 0 ? 0 : y + dy >= h ? h - 1 : y + dy;
          for (let dx = -1; dx <= 1; dx++) {
            const wxv = wx[dx + 1];
            if (wxv === 0) continue;
            const xx = x + dx < 0 ? 0 : x + dx >= w ? w - 1 : x + dx;
            src[(yy * w + xx) * 3 + c] += part * wxv * wyv;
          }
        }
      }
    }
  }
  const docLongSide = o.docLongSide > 0 ? o.docLongSide : Math.max(proxy.srcWidth, proxy.srcHeight);
  const gaussians = S.kernelGaussians(s, docLongSide, 1 / proxy.block);
  const field = phys.A === 0 ? src : H.runToEnd(H.haloForChannels(src, w, h, gaussians));
  // Blurred source-weight map (threshold only): the pixel's own share is compared with its
  // neighbours' weights, as in the full processor.
  let hwMap = null;
  if (wsrc && phys.A !== 0) {
    const wk = H.runToEnd(H.haloForChannels(wsrc, w, h, [gaussians[0], gaussians[0], gaussians[0]]));
    hwMap = new Float32Array(n);
    for (let i = 0; i < n; i++) hwMap[i] = wk[i * 3];
  }
  return { phys, lut, aux, L, Lrest: lin.Lrest, field, wRest, w255, hwMap };
}

function renderPreview(fullProxy, settings, view, opts) {
  let proxy = fullProxy;
  if (opts && opts.draft) {
    if (!fullProxy._draft) fullProxy._draft = downscaleProxy(fullProxy);
    proxy = fullProxy._draft;
  }
  const w = proxy.width;
  const h = proxy.height;
  const out = new Uint8Array(w * h * 3);
  const alpha = proxy.alpha;
  if (view === 'before') {
    out.set(proxy.before);
  } else {
    // Each proxy pixel stands for a block: its non-255 part and its 255 part (sources) are
    // processed separately, turned into display light through the curve, and mixed in display
    // light. Mixing in curve light would let a thin white line (1/12 of a block) brighten the
    // whole block to white under a curve with a jump.
    const { phys, lut, aux, Lrest, field, hwMap } = previewFields(proxy, settings, opts);
    const f = proxy.f255;
    const ex = phys.excess;
    const halo = view === 'halo';
    const srgb = phys.s.mode === 'srgb';
    const R = aux.R;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        for (let c = 0; c < 3; c++) {
          const j = i * 3 + c;
          const a = phys.a[c];
          const inv = phys.inv[c];
          const hv = field[j];
          const lr = Lrest[j];
          const hw = hwMap ? hwMap[i] : 1;
          let e = hv - hw * lr;
          let o = ex ? (e > 0 ? (a <= 1 ? lr + a * e : lr + e * (1 + ((a - 1) * e) / hv)) : lr) : lr + a * e * inv;
          if (halo) o = ex ? o - lr : a * hv * inv;
          let disp = srgb ? (o >= 1 ? 1 : o <= 0 ? 0 : o) : displayLight(lut, R, o);
          const fj = f[j];
          if (fj > 0) {
            e = hv - hw; // the 255 part has linear light 1 for every curve
            o = ex ? (e > 0 ? (a <= 1 ? 1 + a * e : 1 + e * (1 + ((a - 1) * e) / hv)) : 1) : 1 + a * e * inv;
            if (halo) o = ex ? o - 1 : a * hv * inv;
            const d255 = srgb ? (o >= 1 ? 1 : o <= 0 ? 0 : o) : displayLight(lut, R, o);
            disp = fj * d255 + (1 - fj) * disp;
          }
          const noise = NOISE[(((y + NDY[c]) & 63) << 6) + ((x + NDX[c]) & 63)];
          out[j] = encode(T.SRGB_LUT, SRGB_AUX.R, disp, noise);
        }
      }
    }
  }
  if (alpha) {
    for (let i = 0; i < w * h; i++) {
      const al = alpha[i];
      for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(out[i * 3 + c] * al + 128 * (1 - al));
    }
  }
  return { data: out, width: w, height: h };
}

module.exports = { createPreviewBuilder, renderPreview, proxyLinear, previewFields, downscaleProxy };
