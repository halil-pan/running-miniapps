import type { PhotoFilter } from '../models/index';
export const FILTER_WIDTH = 540,
  FILTER_HEIGHT = 720;
const W = FILTER_WIDTH;
// Reuse small scratch arrays. All passes are synchronous and mutate only the photo.
const shift = new Int16Array(W),
  weight = new Float32Array(W);
const prefix = new Int32Array(3 * (W + 1));
const lut = new Uint8Array(256);
for (let i = 0; i < 256; i++) lut[i] = Math.round(3 + 213 * (i / 255) ** 1.36);

export function filterPhoto(d: Uint8ClampedArray, filter: PhotoFilter, value = 50) {
  const H = d.length / (W * 4);
  if (!Number.isInteger(H) || H < 1) throw new Error('Unexpected photo size');
  if (filter === 'original' || value === 0) return;
  const amount = value / 50;
  const mix = Math.min(1, amount);
  const boost = Math.max(0, amount - 1);
  if (filter === 'dusk') {
    for (let i = 0; i < d.length; i += 4) {
      const r = lut[d[i]],
        g = lut[d[i + 1]],
        b = lut[d[i + 2]],
        l = (r * 54 + g * 183 + b * 19) >> 8;
      d[i] = (1 - mix) * d[i] + mix * (1 - boost * 0.37) * (0.75 * r + 0.21 * l);
      d[i + 1] = (1 - mix) * d[i + 1] + mix * (1 - boost * 0.37) * (0.75 * g + 0.25 * l);
      d[i + 2] = (1 - mix) * d[i + 2] + mix * (1 - boost * 0.37) * (0.75 * b + 0.25 * l + 6);
    }
    return;
  }
  if (filter === 'light') return lightTrails(d, H, amount);
  const radius = Math.round(52 * amount),
    core = Math.round(15 * amount);
  const heightScale = FILTER_HEIGHT / H;
  const pan = filter === 'pan';
  const tilt = pan ? 0.75 + 0.25 * amount : 1;
  // Monotone vertical offsets partition the image into disjoint curved scanlines.
  let low = H,
    high = -H;
  for (let x = 0; x < W; x++) {
    const u = x / W - 0.5;
    const s = (shift[x] = Math.round(
      W * tilt * ((pan ? -0.22 : 0.26) * u + (pan ? 0.21 : -0.25) * u * u),
    ));
    low = Math.min(low, s);
    high = Math.max(high, s);
    weight[x] = (u / (pan ? 0.37 - 0.045 * boost : 0.32)) ** 2;
  }
  const rate = 0.035 + 0.026 * (1 - mix) - 0.021 * boost,
    decay = 0.989 - 0.011 * (1 - mix) + 0.005 * boost;
  for (let line = -high; line < H - low; line++) {
    let a = 0,
      b = W;
    while (a < b && (line + shift[a] < 0 || line + shift[a] >= H)) a++;
    while (b > a && (line + shift[b - 1] < 0 || line + shift[b - 1] >= H)) b--;
    if (a === b) continue;
    if (pan) {
      prefix[3 * a] = prefix[3 * a + 1] = prefix[3 * a + 2] = 0;
      for (let x = a; x < b; x++) {
        const j = 3 * x,
          i = ((line + shift[x]) * W + x) * 4;
        prefix[j + 3] = prefix[j] + d[i];
        prefix[j + 4] = prefix[j + 1] + d[i + 1];
        prefix[j + 5] = prefix[j + 2] + d[i + 2];
      }
      for (let x = a; x < b; x++) {
        const y = line + shift[x],
          i = (y * W + x) * 4;
        let t = Math.min(
          1,
          Math.max(0, (weight[x] + ((y * heightScale - 335) / 482) ** 2 - 0.135) * 1.62),
        );
        t = mix * t * t * (3 - 2 * t);
        const l = Math.max(a, x - radius),
          r = Math.min(b, x + radius + 1),
          p = Math.max(a, x - core),
          q = Math.min(b, x + core + 1);
        const f = (t * 0.72) / (r - l),
          g = (t * 0.28) / (q - p);
        for (let c = 0; c < 3; c++)
          d[i + c] =
            (1 - t) * d[i + c] +
            f * (prefix[3 * r + c] - prefix[3 * l + c]) +
            g * (prefix[3 * q + c] - prefix[3 * p + c]);
      }
    } else {
      let R = 0,
        G = 0,
        B = 0,
        peak = 0,
        rr = 0,
        gg = 0,
        bb = 0;
      for (let x = b - 1; x >= a; x--) {
        const y = line + shift[x],
          i = (y * W + x) * 4,
          r = d[i],
          g = d[i + 1],
          bl = d[i + 2];
        const v = (r + 2 * g + bl) * 0.25;
        const t = Math.min(1, 0.12 + weight[x] + ((y * heightScale - 315) / 360) ** 2);
        if (x === b - 1) {
          rr = r;
          gg = g;
          bb = bl;
        }
        rr += (r - rr) * rate;
        gg += (g - gg) * rate;
        bb += (bl - bb) * rate;
        const k = mix * (0.065 + 0.32 * t) + boost * (0.42 - 0.12 * t);
        const f = (mix * t * 0.62 + boost * 0.38) * Math.max(0, (peak - v - 12) / (peak + 1));
        d[i] = r + k * (rr - r) + f * R * (1 - r / 255);
        d[i + 1] = g + k * (gg - g) + f * G * (1 - g / 255);
        d[i + 2] = bl + k * (bb - bl) + f * B * (1 - bl / 255);
        if (v > peak) {
          peak = v;
          R = r;
          G = g;
          B = bl;
        }
        peak *= decay;
        R *= decay;
        G *= decay;
        B *= decay;
      }
    }
  }
}

// Reduce streaks on daylight scenes. Two highlight windows form the core and tail.
function lightTrails(d: Uint8ClampedArray, H: number, amount: number) {
  const threshold = 181 - (amount - 1) * 38;
  const tail = Math.round(95 * amount),
    core = Math.round(25 * amount);
  const mix = Math.min(1, amount);
  const sum = prefix;
  let l = 0;
  for (let i = 0; i < d.length; i += 64) l += d[i] + 2 * d[i + 1] + d[i + 2];
  const gain = Math.min(1, Math.max(0.045, (95 - (l * 4) / (W * H)) / 50));
  for (let y = 0; y < H; y++) {
    const offset = y * W * 4;
    for (let x = 0, j = 0; x < W; x++, j += 3) {
      const k = x * 4,
        r = d[offset + k],
        g = d[offset + k + 1],
        b = d[offset + k + 2],
        a = Math.max(0, Math.max(r, g, b) - threshold);
      sum[j + 3] = sum[j] + r * a;
      sum[j + 4] = sum[j + 1] + g * a;
      sum[j + 5] = sum[j + 2] + b * a;
    }
    for (let x = 0; x < W; x++) {
      const k = x * 4,
        i = offset + k;
      const a = Math.max(0, x - tail),
        b = Math.min(W, x + 6),
        u = Math.max(0, x - core);
      for (let c = 0; c < 3; c++) {
        const v = d[offset + k + c] * (0.96 - 0.14 * gain),
          light =
            (sum[b * 3 + c] - sum[a * 3 + c]) / 3850 + (sum[b * 3 + c] - sum[u * 3 + c]) / 2100;
        d[i + c] =
          (1 - mix) * d[i + c] + mix * (v + ((255 - v) * gain * light) / (light + 103 / amount));
      }
    }
  }
}
