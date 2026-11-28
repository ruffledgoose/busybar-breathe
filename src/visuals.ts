import type { PhaseKind, Rgb, VisualStyle } from "./patterns";

export const VISUAL_W = 44;
export const VISUAL_H = 16;

// 15 smooth brightness steps (o = faintest -> a = brightest highlight), '.' = transparent.
const RAMP = ".onmlkjihgfedcba";
const RAMP_MAX = RAMP.length - 1; // 15

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function hex2(n: number): string {
  const s = clamp(Math.round(n), 0, 255).toString(16);
  return s.length === 1 ? `0${s}` : s;
}

function rgbHex(c: Rgb, mul: number, lift = 0): string {
  const r = c[0] * mul + (255 - c[0]) * lift;
  const g = c[1] * mul + (255 - c[1]) * lift;
  const b = c[2] * mul + (255 - c[2]) * lift;
  return `#${hex2(r)}${hex2(g)}${hex2(b)}`;
}

// Vivid 16-color XPM2 palette: rich saturated midtones, specular highlight only at the very peak.
function paletteHeader(w: number, h: number, c: Rgb): string {
  const lines = [`! XPM2`, `${w} ${h} 16 1`, `. c none`];
  for (let i = 1; i <= RAMP_MAX; i++) {
    const t = i / RAMP_MAX;
    const mul = 0.14 + 0.86 * t;
    const lift = i === RAMP_MAX ? 0.5 : i === RAMP_MAX - 1 ? 0.22 : 0;
    lines.push(`${RAMP[i]} c ${rgbHex(c, mul, lift)}`);
  }
  return lines.join("\n");
}

function shadeChar(v: number): string {
  if (v <= 0.05) return ".";
  const idx = v >= 1 ? RAMP_MAX : (v * RAMP_MAX + 0.5) | 0;
  return RAMP[idx < 1 ? 1 : idx > RAMP_MAX ? RAMP_MAX : idx];
}

/** Quintic smootherstep: zero velocity & zero acceleration at both ends. */
function smootherstep(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/**
 * Plush, non-linear, full-bodied breathing curve inspired by Apple Watch Mindfulness:
 * - Inhale: slow gentle start, lush belly swell through the middle, buoyant linger at the top (0 -> 1).
 * - Hold in: continuous at both boundaries (exact 1.0 at p=0 and p=1), gentle soft float in the middle.
 * - Exhale: soft unhurried release, smooth glide down, calm settle at the bottom (1 -> 0).
 * - Hold out: continuous at both boundaries (exact 0.0 at p=0 and p=1), faint calm pulse in the middle.
 */
export function phaseLevel(kind: PhaseKind, progress: number, _tick: number): number {
  const p = clamp(progress, 0, 1);
  const s = smootherstep(p);
  if (kind === "inhale") return Math.pow(s, 0.76);
  if (kind === "exhale") return 1 - Math.pow(s, 1.2);
  if (kind === "hold_in") return 1 - 0.04 * Math.sin(Math.PI * p);
  return 0.03 * Math.sin(Math.PI * p);
}

let cachedMainKey = "";
let cachedMainXpm = "";
let cachedPaletteKey = "";
let cachedPaletteHeader = "";

function getPaletteHeader(c: Rgb): string {
  const key = `${c[0]},${c[1]},${c[2]}`;
  if (key !== cachedPaletteKey) {
    cachedPaletteKey = key;
    cachedPaletteHeader = paletteHeader(VISUAL_W, VISUAL_H, c);
  }
  return cachedPaletteHeader;
}

/**
 * Generates the 44×16 procedural breathing animation frame as a vivid 16-color XPM2 string.
 * Uses pure squared-distance arithmetic (no sqrt/exp/pow inside pixel loops) for fast JerryScript FPS.
 */
export function breathVisual(
  style: VisualStyle,
  color: Rgb,
  level: number,
  _phase: PhaseKind,
  tick: number,
): string {
  const lvQ = Math.round(clamp(level, 0, 1) * 120);
  const flowQ = style === "wave" ? tick % 128 : 0;
  const key = `${style}:${color[0]},${color[1]},${color[2]}:${lvQ}:${flowQ}`;
  if (key === cachedMainKey) return cachedMainXpm;

  const lv = lvQ / 120;
  const rows: string[] = [getPaletteHeader(color)];

  if (style === "bloom") {
    renderBloom(rows, lv);
  } else if (style === "orb") {
    renderOrb(rows, lv);
  } else if (style === "wave") {
    renderWave(rows, lv, flowQ);
  } else {
    renderLungs(rows, lv);
  }

  cachedMainKey = key;
  cachedMainXpm = rows.join("\n");
  return cachedMainXpm;
}

/**
 * Apple Watch Mindfulness flower:
 * 6 distinct translucent glowing petals with luminous rims that blossom outward and
 * rotate gently on inhale, shimmer cleanly at peak on hold, and fold back into a jewel on exhale.
 */
function renderBloom(rows: string[], lv: number): void {
  const cx = (VISUAL_W - 1) * 0.5;
  const cy = (VISUAL_H - 1) * 0.5;
  const belly = Math.sin(lv * Math.PI * 0.5);
  const orbitX = belly * 11.4;
  const orbitY = belly * 3.1;
  const invRx = 1 / (2.5 + belly * 5.8);
  const invRy = 1 / (2.0 + belly * 3.4);
  // Pure function of breath level: rotates smoothly clockwise on IN, holds poised on HOLD, unwinds on OUT (zero jump).
  const baseAngle = lv * 1.05;
  const rimBoost = 0.42 + lv * 0.30;

  const px0 = cx + Math.cos(baseAngle) * orbitX;
  const py0 = cy + Math.sin(baseAngle) * orbitY;
  const px1 = cx + Math.cos(baseAngle + 1.0472) * orbitX;
  const py1 = cy + Math.sin(baseAngle + 1.0472) * orbitY;
  const px2 = cx + Math.cos(baseAngle + 2.0944) * orbitX;
  const py2 = cy + Math.sin(baseAngle + 2.0944) * orbitY;
  const px3 = cx + Math.cos(baseAngle + 3.1416) * orbitX;
  const py3 = cy + Math.sin(baseAngle + 3.1416) * orbitY;
  const px4 = cx + Math.cos(baseAngle + 4.1888) * orbitX;
  const py4 = cy + Math.sin(baseAngle + 4.1888) * orbitY;
  const px5 = cx + Math.cos(baseAngle + 5.2360) * orbitX;
  const py5 = cy + Math.sin(baseAngle + 5.2360) * orbitY;

  const petalVal = (d2: number): number => {
    // Crisp glowing ring around d2 = 0.72 + soft translucent interior
    const rimDist = Math.abs(d2 - 0.72);
    const rim = rimDist < 0.34 ? (1 - rimDist * 2.94) * rimBoost : 0;
    const body = d2 < 0.85 ? (1 - d2 * 0.6) * 0.24 : 0;
    return rim + body;
  };

  for (let y = 0; y < VISUAL_H; y++) {
    let line = "";
    const dy0 = (y - py0) * invRy; const dy0_2 = dy0 * dy0;
    const dy1 = (y - py1) * invRy; const dy1_2 = dy1 * dy1;
    const dy2 = (y - py2) * invRy; const dy2_2 = dy2 * dy2;
    const dy3 = (y - py3) * invRy; const dy3_2 = dy3 * dy3;
    const dy4 = (y - py4) * invRy; const dy4_2 = dy4 * dy4;
    const dy5 = (y - py5) * invRy; const dy5_2 = dy5 * dy5;

    for (let x = 0; x < VISUAL_W; x++) {
      let acc = 0;
      let dx: number;
      let d2: number;

      if (dy0_2 < 1.08) { dx = (x - px0) * invRx; d2 = dx * dx + dy0_2; if (d2 < 1.08) acc += petalVal(d2); }
      if (dy1_2 < 1.08) { dx = (x - px1) * invRx; d2 = dx * dx + dy1_2; if (d2 < 1.08) acc += petalVal(d2); }
      if (dy2_2 < 1.08) { dx = (x - px2) * invRx; d2 = dx * dx + dy2_2; if (d2 < 1.08) acc += petalVal(d2); }
      if (dy3_2 < 1.08) { dx = (x - px3) * invRx; d2 = dx * dx + dy3_2; if (d2 < 1.08) acc += petalVal(d2); }
      if (dy4_2 < 1.08) { dx = (x - px4) * invRx; d2 = dx * dx + dy4_2; if (d2 < 1.08) acc += petalVal(d2); }
      if (dy5_2 < 1.08) { dx = (x - px5) * invRx; d2 = dx * dx + dy5_2; if (d2 < 1.08) acc += petalVal(d2); }

      // Keep crisp contrast: single petal glows vividly, overlapping intersections pop brightly
      const v = acc > 1 ? 1 : acc;
      line += shadeChar(v);
    }
    rows.push(line);
  }
}

function renderOrb(rows: string[], lv: number): void {
  const cx = (VISUAL_W - 1) * 0.5;
  const cy = (VISUAL_H - 1) * 0.5;
  const belly = Math.sin(lv * Math.PI * 0.5);
  const invRx = 1 / (3.0 + belly * 18.2);
  const invRy = 1 / (1.8 + belly * 6.0);
  const amp = 0.65 + lv * 0.35;

  for (let y = 0; y < VISUAL_H; y++) {
    let line = "";
    const dy = (y - cy) * invRy;
    const dy2 = dy * dy;
    for (let x = 0; x < VISUAL_W; x++) {
      const dx = (x - cx) * invRx;
      const d2 = dx * dx + dy2;
      let v = 0;
      if (d2 < 1.15) {
        const core = 1 - d2 * 0.86;
        const rimDist = Math.abs(d2 - 0.74);
        const rim = rimDist < 0.28 ? (1 - rimDist * 3.57) * (0.38 + lv * 0.34) : 0;
        v = core * amp + rim;
      }
      line += shadeChar(v);
    }
    rows.push(line);
  }
}

function renderWave(rows: string[], lv: number, flow: number): void {
  const phaseShift = flow * 0.16;
  const baseLine = VISUAL_H - 1.3 - lv * 10.8;
  const amp = 0.8 + lv * 2.5;
  const invDepth = 1 / (4.5 + lv * 9.0);

  const surf: number[] = [];
  const envArr: number[] = [];
  for (let x = 0; x < VISUAL_W; x++) {
    const nx = (x / (VISUAL_W - 1)) * 2 - 1;
    const env = Math.max(0.18, 1 - 0.62 * nx * nx);
    const wave = Math.sin(x * 0.24 - phaseShift) + Math.cos(x * 0.14 + phaseShift * 0.65) * 0.45;
    surf.push(baseLine + wave * amp * env);
    envArr.push(env);
  }

  for (let y = 0; y < VISUAL_H; y++) {
    let line = "";
    for (let x = 0; x < VISUAL_W; x++) {
      const dy = y - surf[x];
      let v = 0;
      if (dy >= -1.2) {
        const env = envArr[x];
        if (dy < 0.7) {
          v = (1 - Math.abs(dy) * 0.78) * (0.78 + lv * 0.22) * env + 0.15;
        } else {
          const depth = 1 - dy * invDepth;
          if (depth > 0) v = depth * (0.52 + lv * 0.32) * (0.65 + 0.35 * env);
        }
      }
      line += shadeChar(v);
    }
    rows.push(line);
  }
}

function renderLungs(rows: string[], lv: number): void {
  const cy = 8.2;
  const belly = Math.sin(lv * Math.PI * 0.5);
  const spread = 6.0 + belly * 3.6;
  const leftCx = (VISUAL_W - 1) * 0.5 - spread;
  const rightCx = (VISUAL_W - 1) * 0.5 + spread;
  const invRx = 1 / (2.5 + belly * 7.0);
  const invRy = 1 / (1.9 + belly * 5.4);
  const amp = 0.62 + lv * 0.38;

  for (let y = 0; y < VISUAL_H; y++) {
    let line = "";
    const dy = (y - cy) * invRy;
    const dy2 = dy * dy;
    for (let x = 0; x < VISUAL_W; x++) {
      const dxl = (x - leftCx) * invRx;
      const dxr = (x - rightCx) * invRx;
      const dl2 = dxl * dxl + dy2;
      const dr2 = dxr * dxr + dy2;
      const d2 = dl2 < dr2 ? dl2 : dr2;

      let v = 0;
      if (d2 < 1.15) {
        const fill = 1 - d2 * 0.86;
        const rimDist = Math.abs(d2 - 0.7);
        const rim = rimDist < 0.28 ? (1 - rimDist * 3.57) * (0.36 + lv * 0.34) : 0;
        v = fill * amp + rim;
      }

      if (y <= 6) {
        const midDist = Math.abs(x - (VISUAL_W - 1) * 0.5);
        if (midDist < 1.3) {
          const stem = (1 - midDist * 0.72) * (0.32 + lv * 0.3);
          if (stem > v) v = stem;
        }
      }

      line += shadeChar(v);
    }
    rows.push(line);
  }
}
