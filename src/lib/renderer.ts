import {
  CameraMotion,
  EffectId,
  FilterId,
  KeyframeEasing,
  LutPresetId,
  MediaAsset,
  SceneThemeId,
  SpeedRampPoint,
  StickerId,
  TimelineClip,
  TransformKeyframe,
} from "../types/editor";
import { FILTER_PRESETS, LUT_PRESETS } from "../data/presets";

function seededNoise(n: number): number {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Renders rich procedural animated cinema backdrops onto any 2D canvas.
 * Runs cleanly at 60fps in preview and exports crisply via MediaRecorder.
 */
export function drawProceduralScene(
  ctx: CanvasRenderingContext2D,
  theme: SceneThemeId,
  w: number,
  h: number,
  t: number
): void {
  ctx.save();

  switch (theme) {
    case "castle-trails": {
      // Deep nocturnal sky
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#0b1014");
      sky.addColorStop(0.55, "#192228");
      sky.addColorStop(1, "#12181c");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Subtle atmospheric moonlight
      const moon = ctx.createRadialGradient(w * 0.62, h * 0.34, 8, w * 0.62, h * 0.34, w * 0.45);
      moon.addColorStop(0, "rgba(255, 244, 210, 0.32)");
      moon.addColorStop(0.4, "rgba(45, 212, 191, 0.08)");
      moon.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = moon;
      ctx.fillRect(0, 0, w, h);

      // Distant castle battlements silhouettes on left
      ctx.fillStyle = "#141312";
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.25);
      ctx.lineTo(w * 0.08, h * 0.25);
      ctx.lineTo(w * 0.08, h * 0.16);
      ctx.lineTo(w * 0.17, h * 0.16);
      ctx.lineTo(w * 0.17, h * 0.28);
      ctx.lineTo(w * 0.26, h * 0.24);
      ctx.lineTo(w * 0.26, h * 0.36);
      ctx.lineTo(w * 0.36, h * 0.36);
      ctx.lineTo(w * 0.36, h * 0.56);
      ctx.lineTo(w * 0.52, h * 0.54);
      ctx.lineTo(w * 0.52, h);
      ctx.closePath();
      ctx.fill();

      // Warm castle arches glow
      for (let i = 0; i < 4; i++) {
        const ax = w * (0.06 + i * 0.08);
        const ay = h * (0.48 + i * 0.02);
        const glow = ctx.createRadialGradient(ax, ay, 2, ax, ay, w * 0.06);
        glow.addColorStop(0, "rgba(245, 180, 90, 0.55)");
        glow.addColorStop(1, "rgba(245, 158, 11, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(ax - w * 0.08, ay - h * 0.12, w * 0.16, h * 0.24);
      }

      // Sweeping stone bridge arch
      ctx.fillStyle = "#1f201e";
      ctx.beginPath();
      ctx.moveTo(w * 0.22, h);
      ctx.quadraticCurveTo(w * 0.58, h * 0.42, w, h * 0.58);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Water reflection band
      const water = ctx.createLinearGradient(0, h * 0.68, 0, h);
      water.addColorStop(0, "rgba(20, 48, 54, 0.85)");
      water.addColorStop(1, "rgba(7, 14, 18, 0.96)");
      ctx.fillStyle = water;
      ctx.fillRect(0, h * 0.68, w, h * 0.32);

      // Sweeping golden and cyan light trails (echoing screenshot 2 aesthetic)
      for (let i = 0; i < 14; i++) {
        const isCyan = i % 3 === 0;
        const speed = 0.28 + (i % 5) * 0.07;
        const phase = (t * speed + i * 0.17) % 1;
        const spread = (i - 7) * (h * 0.022);
        ctx.strokeStyle = isCyan
          ? `rgba(45, 212, 191, ${0.28 + 0.35 * Math.sin(t * 1.4 + i)})`
          : `rgba(251, 191, 36, ${0.26 + 0.32 * Math.cos(t * 1.1 + i)})`;
        ctx.lineWidth = isCyan ? 2.4 + (i % 2) * 1.4 : 2.0 + (i % 3);
        ctx.beginPath();
        const x0 = w * (0.28 + phase * 0.2);
        const y0 = h * 0.98 + spread * 0.2;
        const cx = w * 0.58;
        const cy = h * 0.45 + spread;
        const x1 = w * 0.99;
        const y1 = h * 0.52 + spread * 1.1;
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(cx, cy, x1, y1);
        ctx.stroke();
      }

      // Floating glowing bokeh orbs along bridge
      for (let i = 0; i < 28; i++) {
        const px = seededNoise(i + 1) * w;
        const py = h * (0.35 + seededNoise(i + 40) * 0.6);
        const drift = Math.sin(t * (0.6 + (i % 4) * 0.2) + i) * 14;
        const r = 1.5 + seededNoise(i + 80) * 4.5;
        ctx.fillStyle =
          i % 2 === 0 ? "rgba(253, 224, 71, 0.5)" : "rgba(45, 212, 191, 0.45)";
        ctx.beginPath();
        ctx.arc(px + drift, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case "ocean-horizon": {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#102133");
      grad.addColorStop(0.45, "#693e2e");
      grad.addColorStop(0.58, "#d97736");
      grad.addColorStop(0.62, "#132939");
      grad.addColorStop(1, "#071018");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      const sunY = h * 0.54 + Math.sin(t * 0.25) * 6;
      const sun = ctx.createRadialGradient(w * 0.5, sunY, 10, w * 0.5, sunY, w * 0.24);
      sun.addColorStop(0, "rgba(254, 240, 138, 0.92)");
      sun.addColorStop(0.25, "rgba(251, 146, 60, 0.5)");
      sun.addColorStop(1, "rgba(251, 146, 60, 0)");
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, w, h);

      // Animated water shimmer lines
      for (let i = 0; i < 24; i++) {
        const y = h * (0.61 + (i / 24) * 0.39);
        const waveW = w * (0.14 + (i / 24) * 0.45);
        const shift = Math.sin(t * (1.2 + i * 0.1) + i) * 28;
        ctx.fillStyle = `rgba(253, 210, 120, ${0.32 - (i / 24) * 0.2})`;
        ctx.fillRect(w * 0.5 - waveW / 2 + shift, y, waveW, 2 + i * 0.16);
      }
      break;
    }

    case "cosmos-nebula": {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, "#05070e");
      bg.addColorStop(0.5, "#0d1b2a");
      bg.addColorStop(1, "#081218");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const n1 = ctx.createRadialGradient(
        w * (0.35 + 0.08 * Math.sin(t * 0.25)),
        h * 0.42,
        10,
        w * 0.35,
        h * 0.42,
        w * 0.48
      );
      n1.addColorStop(0, "rgba(20, 184, 166, 0.28)");
      n1.addColorStop(0.5, "rgba(56, 189, 248, 0.12)");
      n1.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = n1;
      ctx.fillRect(0, 0, w, h);

      const n2 = ctx.createRadialGradient(
        w * (0.72 + 0.06 * Math.cos(t * 0.2)),
        h * 0.58,
        10,
        w * 0.72,
        h * 0.58,
        w * 0.42
      );
      n2.addColorStop(0, "rgba(99, 102, 241, 0.24)");
      n2.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = n2;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 120; i++) {
        const sx = (seededNoise(i + 2) * w + t * (6 + (i % 5) * 3)) % w;
        const sy = seededNoise(i + 99) * h;
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.8 + i));
        const r = 0.7 + seededNoise(i + 150) * 1.9;
        ctx.fillStyle = `rgba(226, 232, 240, ${tw * 0.85})`;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case "cyber-rain": {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#0b1116");
      bg.addColorStop(1, "#141d26");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // City bokeh lights
      const palette = [
        "rgba(20, 184, 166, 0.25)",
        "rgba(245, 158, 11, 0.24)",
        "rgba(56, 189, 248, 0.22)",
        "rgba(248, 113, 113, 0.18)",
      ];
      for (let i = 0; i < 20; i++) {
        const bx = seededNoise(i + 10) * w;
        const by = h * (0.3 + seededNoise(i + 30) * 0.6);
        const br = 22 + seededNoise(i + 50) * 60;
        const g = ctx.createRadialGradient(bx, by, 2, bx, by, br);
        g.addColorStop(0, palette[i % palette.length]);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }

      // Falling rain streaks
      ctx.strokeStyle = "rgba(203, 213, 225, 0.22)";
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 80; i++) {
        const rx = (seededNoise(i * 3.1) * w * 1.2 - t * 65 + w * 2) % w;
        const ry = (seededNoise(i * 7.3) * h + t * (480 + (i % 6) * 45)) % h;
        const len = 16 + (i % 5) * 8;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 4, ry + len);
        ctx.stroke();
      }
      break;
    }

    case "aurora-peaks": {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#050d14");
      sky.addColorStop(0.65, "#0d242a");
      sky.addColorStop(1, "#060b0f");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Flowing aurora ribbons
      for (let band = 0; band < 3; band++) {
        ctx.beginPath();
        const baseY = h * (0.28 + band * 0.08);
        ctx.moveTo(0, baseY);
        for (let x = 0; x <= w; x += 28) {
          const y =
            baseY +
            Math.sin(x * 0.005 + t * (0.7 + band * 0.2) + band) * (h * 0.07) +
            Math.cos(x * 0.011 - t * 0.4) * (h * 0.03);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h * 0.7);
        ctx.lineTo(0, h * 0.7);
        ctx.closePath();
        const ag = ctx.createLinearGradient(0, baseY - 60, 0, baseY + 130);
        ag.addColorStop(0, "rgba(52, 211, 153, 0)");
        ag.addColorStop(0.45, band === 1 ? "rgba(45, 212, 191, 0.25)" : "rgba(16, 185, 129, 0.22)");
        ag.addColorStop(1, "rgba(16, 185, 129, 0)");
        ctx.fillStyle = ag;
        ctx.fill();
      }

      // Mountain silhouette
      ctx.fillStyle = "#080d12";
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.74);
      ctx.lineTo(w * 0.16, h * 0.56);
      ctx.lineTo(w * 0.31, h * 0.7);
      ctx.lineTo(w * 0.49, h * 0.5);
      ctx.lineTo(w * 0.67, h * 0.69);
      ctx.lineTo(w * 0.84, h * 0.54);
      ctx.lineTo(w, h * 0.72);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case "editorial-studio": {
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.5, w * 0.75);
      bg.addColorStop(0, "#242930");
      bg.addColorStop(1, "#0f1215");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural grid
      ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
      ctx.lineWidth = 1;
      const step = Math.max(40, Math.round(w / 22));
      const offX = (t * 14) % step;
      for (let x = offX; x < w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Soft studio sweep light
      const sweep = ctx.createLinearGradient(
        w * (0.1 + 0.3 * Math.sin(t * 0.35)),
        0,
        w * 0.9,
        h
      );
      sweep.addColorStop(0, "rgba(20, 184, 166, 0.14)");
      sweep.addColorStop(0.5, "rgba(255, 255, 255, 0.03)");
      sweep.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = sweep;
      ctx.fillRect(0, 0, w, h);
      break;
    }

    case "desert-sunset": {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#2c1824");
      sky.addColorStop(0.45, "#a84a2a");
      sky.addColorStop(0.7, "#f09c48");
      sky.addColorStop(1, "#2a140f");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Layered drifting dunes
      for (let layer = 0; layer < 3; layer++) {
        const yBase = h * (0.58 + layer * 0.11);
        ctx.fillStyle = layer === 0 ? "#6e2e1d" : layer === 1 ? "#4c1f14" : "#240f0b";
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 32) {
          const y =
            yBase +
            Math.sin(x * (0.004 + layer * 0.001) + layer * 2 + t * 0.1) * (h * 0.055);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }

    case "emerald-forest": {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#0b1e1b");
      bg.addColorStop(0.5, "#153830");
      bg.addColorStop(1, "#081210");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Volumetric morning rays
      for (let i = 0; i < 6; i++) {
        const rx = w * (0.1 + i * 0.16) + Math.sin(t * 0.3 + i) * 20;
        const rg = ctx.createLinearGradient(rx, 0, rx + w * 0.14, h);
        rg.addColorStop(0, "rgba(167, 243, 208, 0.14)");
        rg.addColorStop(1, "rgba(167, 243, 208, 0)");
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(rx, 0);
        ctx.lineTo(rx + w * 0.08, 0);
        ctx.lineTo(rx + w * 0.24, h);
        ctx.lineTo(rx + w * 0.06, h);
        ctx.closePath();
        ctx.fill();
      }

      // Stylized pine trunks
      ctx.fillStyle = "#060e0c";
      for (let i = 0; i < 12; i++) {
        const tx = (i / 12) * w + seededNoise(i) * 35;
        const tw = 12 + (i % 4) * 9;
        ctx.fillRect(tx, 0, tw, h);
      }
      break;
    }
  }

  ctx.restore();
}

export function applyCameraMotion(
  ctx: CanvasRenderingContext2D,
  motion: CameraMotion | undefined,
  progress: number,
  w: number,
  h: number
): void {
  const p = Math.max(0, Math.min(1, progress));
  let scale = 1;
  let tx = 0;
  let ty = 0;

  switch (motion) {
    case "zoom-in":
      scale = 1 + p * 0.12;
      break;
    case "zoom-out":
      scale = 1.12 - p * 0.12;
      break;
    case "pan-left":
      scale = 1.12;
      tx = (0.5 - p) * w * 0.08;
      break;
    case "pan-right":
      scale = 1.12;
      tx = (p - 0.5) * w * 0.08;
      break;
    case "pulse":
      scale = 1.03 + Math.sin(p * Math.PI * 2) * 0.04;
      break;
    case "drift":
      scale = 1.08;
      tx = Math.sin(p * Math.PI) * w * 0.03;
      ty = Math.cos(p * Math.PI) * h * 0.02;
      break;
    default:
      break;
  }

  ctx.translate(w / 2 + tx, h / 2 + ty);
  ctx.scale(scale, scale);
  ctx.translate(-w / 2, -h / 2);
}

export function buildCssFilter(
  filterId: FilterId,
  brightness: number,
  contrast: number,
  saturation: number
): string {
  const preset = FILTER_PRESETS.find((f) => f.id === filterId)?.css || "none";
  const adj = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
  return preset === "none" ? adj : `${preset} ${adj}`;
}

export function buildLutCssFilter(lutId: LutPresetId | undefined, intensity = 100): string {
  if (!lutId || lutId === "none" || intensity <= 0) return "none";
  const preset = LUT_PRESETS.find((l) => l.id === lutId);
  if (!preset) return "none";
  const k = Math.max(0, Math.min(1, intensity / 100));
  const lerp1 = (target: number) => 1 + (target - 1) * k;
  const parts = [
    `brightness(${Math.round(lerp1(preset.css.brightness) * 100)}%)`,
    `contrast(${Math.round(lerp1(preset.css.contrast) * 100)}%)`,
    `saturate(${Math.round(lerp1(preset.css.saturate) * 100)}%)`,
  ];
  if (preset.css.grayscale) {
    parts.push(`grayscale(${Math.round(preset.css.grayscale * k * 100)}%)`);
  }
  if (preset.css.sepia) {
    parts.push(`sepia(${Math.round(preset.css.sepia * k * 100)}%)`);
  }
  if (preset.css.hueRotate) {
    parts.push(`hue-rotate(${Math.round(preset.css.hueRotate * k)}deg)`);
  }
  return parts.join(" ");
}

/**
 * Applies cinematic split-tone shadow & highlight wash for the active LUT preset.
 */
export function drawLutGrade(
  ctx: CanvasRenderingContext2D,
  lutId: LutPresetId | undefined,
  intensity: number | undefined,
  w: number,
  h: number
): void {
  if (!lutId || lutId === "none") return;
  const k = Math.max(0, Math.min(1, (intensity ?? 100) / 100));
  if (k <= 0.01) return;
  const preset = LUT_PRESETS.find((l) => l.id === lutId);
  if (!preset) return;

  ctx.save();
  ctx.globalAlpha = k;

  // Shadow split-tone wash (soft-light / multiply depth)
  ctx.globalCompositeOperation = "soft-light";
  const shadowGrad = ctx.createLinearGradient(0, h, w * 0.4, 0);
  shadowGrad.addColorStop(0, preset.shadowTint);
  shadowGrad.addColorStop(0.65, "rgba(0,0,0,0)");
  ctx.fillStyle = shadowGrad;
  ctx.fillRect(0, 0, w, h);

  // Highlight split-tone wash (screen glow)
  ctx.globalCompositeOperation = "screen";
  const highGrad = ctx.createRadialGradient(w * 0.72, h * 0.25, 10, w * 0.72, h * 0.25, w * 0.75);
  highGrad.addColorStop(0, preset.highlightTint);
  highGrad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = highGrad;
  ctx.fillRect(0, 0, w, h);

  ctx.restore();
}

export function drawPostEffects(
  ctx: CanvasRenderingContext2D,
  effect: EffectId,
  filterId: FilterId,
  w: number,
  h: number,
  t: number
): void {
  const filterTint = FILTER_PRESETS.find((f) => f.id === filterId)?.tint;
  if (filterTint) {
    ctx.fillStyle = filterTint;
    ctx.fillRect(0, 0, w, h);
  }

  if (effect === "vignette") {
    const v = ctx.createRadialGradient(w / 2, h / 2, w * 0.25, w / 2, h / 2, w * 0.72);
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, "rgba(0,0,0,0.68)");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
  } else if (effect === "letterbox") {
    const bar = Math.round(h * 0.11);
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, w, bar);
    ctx.fillRect(0, h - bar, w, bar);
  } else if (effect === "film-grain") {
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    for (let i = 0; i < 160; i++) {
      const gx = seededNoise(i + Math.floor(t * 24) * 3.1) * w;
      const gy = seededNoise(i * 1.7 + Math.floor(t * 24) * 5.2) * h;
      ctx.fillRect(gx, gy, 2, 2);
    }
    ctx.restore();
  } else if (effect === "soft-bloom") {
    const g = ctx.createRadialGradient(w / 2, h * 0.45, 20, w / 2, h * 0.45, w * 0.6);
    g.addColorStop(0, "rgba(255,255,255,0.12)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (effect === "light-leaks") {
    const lx = w * (0.1 + 0.15 * Math.sin(t * 0.8));
    const lg = ctx.createRadialGradient(lx, h * 0.2, 10, lx, h * 0.2, w * 0.52);
    lg.addColorStop(0, "rgba(251, 146, 60, 0.34)");
    lg.addColorStop(0.5, "rgba(245, 158, 11, 0.1)");
    lg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, w, h);
  } else if (effect === "scanlines") {
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1.5);
    }
  } else if (effect === "chromatic") {
    ctx.strokeStyle = "rgba(20, 184, 166, 0.25)";
    ctx.lineWidth = Math.max(4, w * 0.008);
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.strokeStyle = "rgba(244, 63, 94, 0.18)";
    ctx.strokeRect(6, 6, w - 12, h - 12);
  } else if (effect === "pulse-glow") {
    const alpha = 0.04 + 0.06 * Math.abs(Math.sin(t * 3.0));
    ctx.fillStyle = `rgba(45, 212, 191, ${alpha})`;
    ctx.fillRect(0, 0, w, h);
  }
}

export function drawTitleOverlay(
  ctx: CanvasRenderingContext2D,
  clip: TimelineClip,
  localTime: number,
  w: number,
  h: number
): void {
  const title = clip.titleText || "";
  const subtitle = clip.subtitleText || "";
  if (!title && !subtitle && !clip.stickerId) return;

  ctx.save();

  // Compute animation progress (0..1)
  const animDur = Math.min(0.65, clip.duration * 0.35);
  const inP = animDur > 0 ? Math.min(1, localTime / animDur) : 1;
  const outDur = Math.min(0.45, clip.fadeOut || 0.3);
  const outP = outDur > 0 ? Math.min(1, Math.max(0, (clip.duration - localTime) / outDur)) : 1;
  const alpha = Math.min(inP, outP) * (clip.opacity ?? 1);
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  let offsetY = 0;
  let scale = 1;
  let visibleTitle = title;

  if (clip.titleAnimation === "slide-up") {
    offsetY = (1 - inP) * 28 * (h / 720);
  } else if (clip.titleAnimation === "pop") {
    scale = 0.85 + 0.15 * Math.sin(inP * (Math.PI / 2));
  } else if (clip.titleAnimation === "typewriter") {
    const chars = Math.max(1, Math.ceil(title.length * Math.min(1, localTime / Math.max(0.6, clip.duration * 0.45))));
    visibleTitle = title.slice(0, chars);
  }

  // Sticker rendering
  if (clip.stickerId) {
    drawSticker(ctx, clip.stickerId, w, h, clip.posX ?? 82, clip.posY ?? 22, localTime);
    ctx.restore();
    return;
  }

  const baseSize = Math.round(((clip.fontSize || 48) / 1080) * h);
  const yCenter = ((clip.posY ?? 50) / 100) * h + offsetY;
  const xAnchor =
    typeof clip.posX === "number"
      ? (clip.posX / 100) * w
      : clip.textAlign === "left"
      ? w * 0.08
      : clip.textAlign === "right"
      ? w * 0.92
      : w * 0.5;

  ctx.translate(xAnchor, yCenter);
  ctx.scale(scale, scale);
  ctx.textAlign = clip.textAlign || "center";
  ctx.textBaseline = "middle";

  const titleFont = `700 ${baseSize}px "Plus Jakarta Sans", sans-serif`;
  const subFont = `500 ${Math.round(baseSize * 0.44)}px "Manrope", sans-serif`;

  ctx.font = titleFont;
  const titleMetrics = ctx.measureText(visibleTitle);
  let subW = 0;
  if (subtitle) {
    ctx.font = subFont;
    subW = ctx.measureText(subtitle).width;
  }
  const boxW = Math.min(w * 0.88, Math.max(titleMetrics.width, subW) + baseSize * 1.1);
  const boxH = subtitle ? baseSize * 2.15 : baseSize * 1.45;

  const boxX =
    clip.textAlign === "left" ? -baseSize * 0.45 : clip.textAlign === "right" ? -boxW + baseSize * 0.45 : -boxW / 2;

  if (clip.titleBg && clip.titleBg !== "rgba(0,0,0,0)") {
    ctx.fillStyle = clip.titleBg;
    ctx.beginPath();
    ctx.roundRect(boxX, -boxH / 2, boxW, boxH, 8);
    ctx.fill();
  }

  // Subtle dark shadow for contrast on bare text
  ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;

  ctx.font = titleFont;
  if (clip.titleAnimation === "karaoke" && visibleTitle.trim()) {
    const words = visibleTitle.trim().split(/\s+/);
    const activeIdx = Math.min(
      words.length - 1,
      Math.max(0, Math.floor((localTime / Math.max(0.2, clip.duration)) * words.length))
    );
    const maxLineW = w * 0.84;
    const spaceW = ctx.measureText(" ").width;
    const wordWidths = words.map((wd) => ctx.measureText(wd).width);
    const totalW = Math.min(
      maxLineW,
      wordWidths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, words.length - 1)
    );
    const scaleX = totalW > 0 ? totalW / Math.max(totalW, wordWidths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, words.length - 1)) : 1;
    const drawY = subtitle ? -baseSize * 0.28 : 0;

    ctx.save();
    ctx.textAlign = "left";
    let cursorX =
      clip.textAlign === "left"
        ? 0
        : clip.textAlign === "right"
        ? -totalW
        : -totalW / 2;
    ctx.scale(scaleX, 1);
    words.forEach((wd, i) => {
      const ww = wordWidths[i];
      if (i === activeIdx) {
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#14b8a6";
        ctx.beginPath();
        ctx.roundRect(cursorX - 5, drawY - baseSize * 0.62, ww + 10, baseSize * 1.24, 6);
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = "#081211";
      } else if (i < activeIdx) {
        ctx.fillStyle = clip.titleColor || "#ffffff";
      } else {
        ctx.fillStyle = "rgba(226, 232, 240, 0.55)";
      }
      ctx.fillText(wd, cursorX, drawY);
      cursorX += ww + spaceW;
    });
    ctx.restore();
  } else {
    ctx.fillStyle = clip.titleColor || "#ffffff";
    ctx.fillText(visibleTitle, 0, subtitle ? -baseSize * 0.28 : 0, w * 0.84);
  }

  if (subtitle) {
    ctx.shadowBlur = 8;
    ctx.font = subFont;
    ctx.fillStyle = clip.titleStyle === "breaking-bar" ? "#0f172a" : "rgba(230,234,238,0.92)";
    ctx.fillText(subtitle, 0, baseSize * 0.48, w * 0.84);
  }

  ctx.restore();
}

function drawSticker(
  ctx: CanvasRenderingContext2D,
  stickerId: StickerId,
  w: number,
  h: number,
  posX: number,
  posY: number,
  t: number
): void {
  const pulse = 1 + 0.04 * Math.sin(t * 5);
  const x = (posX / 100) * w;
  const y = (posY / 100) * h;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);

  const labelMap: Record<StickerId, { text: string; bg: string; fg: string }> = {
    subscribe: { text: "SUBSCRIBE", bg: "#dc2626", fg: "#ffffff" },
    live: { text: "● LIVE", bg: "#b91c1c", fg: "#ffffff" },
    arrow: { text: "→ WATCH", bg: "#14b8a6", fg: "#0b1116" },
    like: { text: "👍 LIKE", bg: "#2563eb", fg: "#ffffff" },
    "play-badge": { text: "HD 60FPS", bg: "#f59e0b", fg: "#111316" },
    countdown: { text: `${Math.max(1, 3 - (Math.floor(t) % 3))}`, bg: "#1e293b", fg: "#2dd4bf" },
    starburst: { text: "★ NEW", bg: "#059669", fg: "#ffffff" },
    location: { text: "◎ ON LOCATION", bg: "#191c20", fg: "#f8fafc" },
  };
  const info = labelMap[stickerId];
  const fontSize = Math.max(14, Math.round(h * 0.032));
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  const tw = ctx.measureText(info.text).width;
  const pw = tw + fontSize * 1.4;
  const ph = fontSize * 2.0;

  ctx.fillStyle = info.bg;
  ctx.beginPath();
  ctx.roundRect(-pw / 2, -ph / 2, pw, ph, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = info.fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(info.text, 0, 1);
  ctx.restore();
}

export interface MediaCache {
  videos: Map<string, HTMLVideoElement>;
  images: Map<string, HTMLImageElement>;
}

function easeValue(t: number, easing: KeyframeEasing): number {
  const x = Math.max(0, Math.min(1, t));
  switch (easing) {
    case "ease-in":
      return x * x;
    case "ease-out":
      return 1 - (1 - x) * (1 - x);
    case "ease-in-out":
      return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
    default:
      return x;
  }
}

export interface InterpolatedTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  rotation: number;
  opacity: number;
}

/**
 * Smoothly interpolates clip scale, X/Y position, rotation, and opacity across
 * sorted custom keyframes at `localTime` (seconds relative to clip start).
 */
export function interpolateClipTransform(
  clip: TimelineClip,
  localTime: number
): InterpolatedTransform {
  const kfs: TransformKeyframe[] = clip.keyframes
    ? [...clip.keyframes].sort((a, b) => a.time - b.time)
    : [];

  if (kfs.length === 0) {
    return {
      scale: clip.scale ?? 1,
      offsetX: clip.offsetX ?? 0,
      offsetY: clip.offsetY ?? 0,
      rotation: clip.rotation ?? 0,
      opacity: clip.opacity ?? 1,
    };
  }

  if (kfs.length === 1 || localTime <= kfs[0].time) {
    const k = kfs[0];
    return {
      scale: k.scale,
      offsetX: k.offsetX,
      offsetY: k.offsetY,
      rotation: k.rotation,
      opacity: k.opacity,
    };
  }

  const last = kfs[kfs.length - 1];
  if (localTime >= last.time) {
    return {
      scale: last.scale,
      offsetX: last.offsetX,
      offsetY: last.offsetY,
      rotation: last.rotation,
      opacity: last.opacity,
    };
  }

  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i];
    const b = kfs[i + 1];
    if (localTime >= a.time && localTime <= b.time) {
      const span = Math.max(0.0001, b.time - a.time);
      const rawP = (localTime - a.time) / span;
      const p = easeValue(rawP, a.easing || "linear");
      const lerp = (v1: number, v2: number) => v1 + (v2 - v1) * p;
      return {
        scale: lerp(a.scale, b.scale),
        offsetX: lerp(a.offsetX, b.offsetX),
        offsetY: lerp(a.offsetY, b.offsetY),
        rotation: lerp(a.rotation, b.rotation),
        opacity: lerp(a.opacity, b.opacity),
      };
    }
  }

  return {
    scale: clip.scale ?? 1,
    offsetX: clip.offsetX ?? 0,
    offsetY: clip.offsetY ?? 0,
    rotation: clip.rotation ?? 0,
    opacity: clip.opacity ?? 1,
  };
}

/**
 * Smoothly samples the clip playback speed multiplier (0.25x to 4.0x) at normalized progress (0..1).
 */
export function sampleSpeedAtProgress(clip: TimelineClip, progress: number): number {
  const base = Math.max(0.25, Math.min(4, clip.speed || 1));
  const pts: SpeedRampPoint[] = clip.speedRamp
    ? [...clip.speedRamp].sort((a, b) => a.progress - b.progress)
    : [];
  if (pts.length === 0) return base;

  const p = Math.max(0, Math.min(1, progress));
  if (pts.length === 1 || p <= pts[0].progress) return Math.max(0.25, Math.min(4, pts[0].speed));
  const last = pts[pts.length - 1];
  if (p >= last.progress) return Math.max(0.25, Math.min(4, last.speed));

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (p >= a.progress && p <= b.progress) {
      const span = Math.max(0.0001, b.progress - a.progress);
      const t = (p - a.progress) / span;
      // Cosine ease for smooth cinema speed transitions
      const eased = (1 - Math.cos(t * Math.PI)) / 2;
      return Math.max(0.25, Math.min(4, a.speed + (b.speed - a.speed) * eased));
    }
  }
  return base;
}

/**
 * Integrates the clip speed ramp curve from 0 to `clipElapsed` to produce continuous
 * remapped media time for both procedural scenes and HTML5 video playback.
 */
export function integrateSpeedTime(clip: TimelineClip, clipElapsed: number): number {
  const elapsed = Math.max(0, clipElapsed);
  if (!clip.speedRamp || clip.speedRamp.length === 0 || clip.duration <= 0) {
    return elapsed * (clip.speed || 1);
  }
  const steps = Math.max(8, Math.min(48, Math.ceil(elapsed * 12)));
  const dt = elapsed / steps;
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    const midP = ((i + 0.5) * dt) / clip.duration;
    sum += sampleSpeedAtProgress(clip, midP) * dt;
  }
  return sum;
}

function easeInOutCubic(t: number): number {
  const p = Math.max(0, Math.min(1, t));
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}

function drawVideoClipSurface(
  ctx: CanvasRenderingContext2D,
  clip: TimelineClip,
  clipElapsed: number,
  w: number,
  h: number,
  assetMap: Map<string, MediaAsset>,
  mediaCache: MediaCache
): void {
  const localTime = Math.max(0, integrateSpeedTime(clip, clipElapsed));
  const progress = clip.duration > 0 ? Math.max(0, Math.min(1, clipElapsed / clip.duration)) : 0;
  const tr = interpolateClipTransform(clip, clipElapsed);
  const hasKeyframes = Boolean(clip.keyframes && clip.keyframes.length > 0);

  const baseFilter = buildCssFilter(
    clip.filter || "none",
    clip.brightness ?? 100,
    clip.contrast ?? 100,
    clip.saturation ?? 100
  );
  const lutFilter = buildLutCssFilter(clip.lut, clip.lutIntensity ?? 100);
  ctx.filter = lutFilter === "none" ? baseFilter : `${baseFilter} ${lutFilter}`;

  ctx.translate(w / 2 + tr.offsetX * (w / 100), h / 2 + tr.offsetY * (h / 100));
  if (tr.rotation) ctx.rotate((tr.rotation * Math.PI) / 180);
  if (tr.scale && tr.scale !== 1) ctx.scale(tr.scale, tr.scale);
  ctx.translate(-w / 2, -h / 2);

  if (!hasKeyframes) {
    applyCameraMotion(ctx, clip.cameraMotion, progress, w, h);
  }

  const asset = clip.assetId ? assetMap.get(clip.assetId) : undefined;
  if (asset && asset.url && asset.type === "video") {
    const vid = mediaCache.videos.get(asset.id);
    if (vid && vid.readyState >= 2) {
      drawMediaCover(ctx, vid, vid.videoWidth || w, vid.videoHeight || h, w, h);
    } else {
      drawProceduralScene(ctx, clip.sceneTheme || "editorial-studio", w, h, localTime);
    }
  } else if (asset && asset.url && asset.type === "image") {
    const img = mediaCache.images.get(asset.id);
    if (img && img.complete && img.naturalWidth > 0) {
      drawMediaCover(ctx, img, img.naturalWidth, img.naturalHeight, w, h);
    } else {
      drawProceduralScene(ctx, clip.sceneTheme || "editorial-studio", w, h, localTime);
    }
  } else {
    drawProceduralScene(ctx, clip.sceneTheme || "castle-trails", w, h, localTime);
  }
  ctx.filter = "none";
}

function findAdjacentPreviousClip(
  clip: TimelineClip,
  allClips: TimelineClip[],
  tracksHidden: Set<string>
): TimelineClip | null {
  let best: TimelineClip | null = null;
  let bestDist = 0.3;
  for (const c of allClips) {
    if (c.kind !== "video" || c.id === clip.id || tracksHidden.has(c.trackId)) continue;
    if (c.trackId !== clip.trackId) continue;
    if (c.start >= clip.start) continue;
    const dist = Math.abs(c.start + c.duration - clip.start);
    if (dist <= bestDist) {
      bestDist = dist;
      best = c;
    }
  }
  return best;
}

/**
 * Composites all active video, image, animated-scene, and title/sticker tracks at time `currentTime`.
 */
export function renderCompositeFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  currentTime: number,
  clips: TimelineClip[],
  tracksHidden: Set<string>,
  assets: MediaAsset[],
  mediaCache: MediaCache
): void {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#090b0d";
  ctx.fillRect(0, 0, w, h);

  const assetMap = new Map(assets.map((a) => [a.id, a]));

  // Active video/image/scene clips ordered bottom-to-top
  const videoClips = clips
    .filter(
      (c) =>
        c.kind === "video" &&
        !tracksHidden.has(c.trackId) &&
        currentTime >= c.start &&
        currentTime <= c.start + c.duration
    )
    .sort((a, b) => a.start - b.start);

  for (const clip of videoClips) {
    const clipElapsed = Math.max(0, currentTime - clip.start);
    const tr = interpolateClipTransform(clip, clipElapsed);
    const hasTransition = clip.transitionIn && clip.transitionIn !== "none";
    const trDur = hasTransition
      ? Math.max(0.15, Math.min(clip.duration * 0.85, clip.transitionDuration || 0.55))
      : 0;
    const rawTrP = trDur > 0 ? Math.min(1, clipElapsed / trDur) : 1;
    const isTransitioning = hasTransition && rawTrP < 1;
    const e = easeInOutCubic(rawTrP);
    const mode = clip.transitionIn;

    // Fade in / out envelope multiplied with keyframed opacity
    let alpha = tr.opacity;
    if (clip.fadeIn > 0 && clipElapsed < clip.fadeIn) {
      alpha *= clipElapsed / clip.fadeIn;
    }
    if (clip.fadeOut > 0 && clip.start + clip.duration - currentTime < clip.fadeOut) {
      alpha *= (clip.start + clip.duration - currentTime) / clip.fadeOut;
    }

    // Dual-clip handoff: render adjacent outgoing clip underneath during active transition
    if (isTransitioning) {
      const prevClip = findAdjacentPreviousClip(clip, clips, tracksHidden);
      if (prevClip) {
        const prevElapsed = Math.max(0, prevClip.duration - 0.01);
        ctx.save();
        if (mode === "slide-left") {
          ctx.translate(-e * w, 0);
        } else if (mode === "slide-right") {
          ctx.translate(e * w, 0);
        } else if (mode === "slide-up") {
          ctx.translate(0, -e * h);
        } else if (mode === "slide-down") {
          ctx.translate(0, e * h);
        } else if (mode === "zoom") {
          const zs = 1 + 0.32 * e;
          ctx.translate(w / 2, h / 2);
          ctx.scale(zs, zs);
          ctx.translate(-w / 2, -h / 2);
          ctx.globalAlpha = Math.max(0, 1 - e * 0.85);
        } else if (mode === "zoom-out") {
          const zs = 1 - 0.32 * e;
          ctx.translate(w / 2, h / 2);
          ctx.scale(zs, zs);
          ctx.translate(-w / 2, -h / 2);
          ctx.globalAlpha = Math.max(0, 1 - e * 0.85);
        } else if (mode === "zoom-spin") {
          const zs = 1 + 0.38 * e;
          ctx.translate(w / 2, h / 2);
          ctx.rotate((e * 18 * Math.PI) / 180);
          ctx.scale(zs, zs);
          ctx.translate(-w / 2, -h / 2);
          ctx.globalAlpha = Math.max(0, 1 - e);
        }
        drawVideoClipSurface(ctx, prevClip, prevElapsed, w, h, assetMap, mediaCache);
        ctx.restore();
      }
    }

    // Incoming clip with transition transform / clip mask
    ctx.save();
    let wipeEdge: { type: "x" | "y" | "diag" | "circle"; val: number } | null = null;

    if (isTransitioning) {
      if (mode === "fade") {
        alpha *= e;
      } else if (mode === "slide-left") {
        ctx.translate((1 - e) * w, 0);
      } else if (mode === "slide-right") {
        ctx.translate(-(1 - e) * w, 0);
      } else if (mode === "slide-up") {
        ctx.translate(0, (1 - e) * h);
      } else if (mode === "slide-down") {
        ctx.translate(0, -(1 - e) * h);
      } else if (mode === "zoom") {
        const zs = 1.38 - 0.38 * e;
        ctx.translate(w / 2, h / 2);
        ctx.scale(zs, zs);
        ctx.translate(-w / 2, -h / 2);
        alpha *= e;
      } else if (mode === "zoom-out") {
        const zs = 0.68 + 0.32 * e;
        ctx.translate(w / 2, h / 2);
        ctx.scale(zs, zs);
        ctx.translate(-w / 2, -h / 2);
        alpha *= e;
      } else if (mode === "zoom-spin") {
        const zs = 0.72 + 0.28 * e;
        ctx.translate(w / 2, h / 2);
        ctx.rotate(((1 - e) * -18 * Math.PI) / 180);
        ctx.scale(zs, zs);
        ctx.translate(-w / 2, -h / 2);
        alpha *= e;
      } else if (mode === "wipe") {
        const x = w * e;
        ctx.beginPath();
        ctx.rect(0, 0, x, h);
        ctx.clip();
        wipeEdge = { type: "x", val: x };
      } else if (mode === "wipe-left") {
        const x = w * (1 - e);
        ctx.beginPath();
        ctx.rect(x, 0, w - x, h);
        ctx.clip();
        wipeEdge = { type: "x", val: x };
      } else if (mode === "wipe-up") {
        const y = h * (1 - e);
        ctx.beginPath();
        ctx.rect(0, y, w, h - y);
        ctx.clip();
        wipeEdge = { type: "y", val: y };
      } else if (mode === "wipe-down") {
        const y = h * e;
        ctx.beginPath();
        ctx.rect(0, 0, w, y);
        ctx.clip();
        wipeEdge = { type: "y", val: y };
      } else if (mode === "wipe-diagonal") {
        const span = w + h * 0.45;
        const offset = span * e;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(offset, 0);
        ctx.lineTo(offset - h * 0.45, h);
        ctx.lineTo(0, h);
        ctx.closePath();
        ctx.clip();
        wipeEdge = { type: "diag", val: offset };
      } else if (mode === "wipe-circle") {
        const maxR = Math.hypot(w / 2, h / 2) + 8;
        const r = maxR * e;
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, Math.max(0, r), 0, Math.PI * 2);
        ctx.clip();
        wipeEdge = { type: "circle", val: r };
      }
    }

    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    drawVideoClipSurface(ctx, clip, clipElapsed, w, h, assetMap, mediaCache);
    ctx.restore();

    // Subtle glowing edge sheen along active wipe boundaries
    if (wipeEdge && e > 0.02 && e < 0.98) {
      ctx.save();
      ctx.strokeStyle = "rgba(45, 212, 191, 0.55)";
      ctx.lineWidth = Math.max(2, w * 0.003);
      ctx.beginPath();
      if (wipeEdge.type === "x") {
        ctx.moveTo(wipeEdge.val, 0);
        ctx.lineTo(wipeEdge.val, h);
      } else if (wipeEdge.type === "y") {
        ctx.moveTo(0, wipeEdge.val);
        ctx.lineTo(w, wipeEdge.val);
      } else if (wipeEdge.type === "diag") {
        ctx.moveTo(wipeEdge.val, 0);
        ctx.lineTo(wipeEdge.val - h * 0.45, h);
      } else if (wipeEdge.type === "circle") {
        ctx.arc(w / 2, h / 2, wipeEdge.val, 0, Math.PI * 2);
      }
      ctx.stroke();
      ctx.restore();
    }

    drawLutGrade(ctx, clip.lut, clip.lutIntensity ?? 100, w, h);
    drawPostEffects(ctx, clip.effect || "none", clip.filter || "none", w, h, currentTime);

    if (mode === "flash" && isTransitioning) {
      const peak = Math.sin(rawTrP * Math.PI);
      ctx.fillStyle = `rgba(255,255,255,${peak * 0.9})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  // Active title/caption/sticker clips
  const titleClips = clips
    .filter(
      (c) =>
        c.kind === "title" &&
        !tracksHidden.has(c.trackId) &&
        currentTime >= c.start &&
        currentTime <= c.start + c.duration
    )
    .sort((a, b) => a.start - b.start);

  for (const tClip of titleClips) {
    drawTitleOverlay(ctx, tClip, currentTime - tClip.start, w, h);
  }
}

function drawMediaCover(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sw: number,
  sh: number,
  dw: number,
  dh: number
): void {
  const sRatio = sw / Math.max(1, sh);
  const dRatio = dw / Math.max(1, dh);
  let rx = 0;
  let ry = 0;
  let rw = dw;
  let rh = dh;
  if (sRatio > dRatio) {
    rw = dh * sRatio;
    rx = (dw - rw) / 2;
  } else {
    rh = dw / sRatio;
    ry = (dh - rh) / 2;
  }
  ctx.drawImage(source, rx, ry, rw, rh);
}
