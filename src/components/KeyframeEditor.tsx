import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Diamond,
  RotateCcw,
  Trash2,
} from "lucide-react";
import {
  KeyframeEasing,
  TimelineClip,
  TransformKeyframe,
  generateId,
} from "../types/editor";
import { interpolateClipTransform } from "../lib/renderer";

interface KeyframeEditorProps {
  clip: TimelineClip;
  currentTime: number;
  onUpdateClip: (id: string, patch: Partial<TimelineClip>) => void;
  onSeek: (t: number) => void;
}

type GraphMode = "path" | "scale" | "opacity";

type PresetKind =
  | "zoom-in"
  | "zoom-out"
  | "pan-lr"
  | "pop-focus"
  | "diagonal"
  | "scale-pulse"
  | "fade-io"
  | "pop-in";

function sortKeyframes(list: TransformKeyframe[]): TransformKeyframe[] {
  return [...list].sort((a, b) => a.time - b.time);
}

const EASING_OPTIONS: Array<{ id: KeyframeEasing; label: string }> = [
  { id: "ease-in-out", label: "Ease In-Out" },
  { id: "ease-out", label: "Ease Out" },
  { id: "ease-in", label: "Ease In" },
  { id: "linear", label: "Linear" },
];

const CURVE_W = 220;
const CURVE_H = 104;
const CURVE_PAD_LEFT = 28;
const CURVE_PAD_RIGHT = 10;
const CURVE_PAD_TOP = 10;
const CURVE_PAD_BOTTOM = 16;

const CURVE_PLOT_W = CURVE_W - CURVE_PAD_LEFT - CURVE_PAD_RIGHT;
const CURVE_PLOT_H = CURVE_H - CURVE_PAD_TOP - CURVE_PAD_BOTTOM;

const SCALE_MIN = 0.4;
const SCALE_MAX = 2.5;
const OPACITY_MIN = 0;
const OPACITY_MAX = 1;

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val));
}

export function KeyframeEditor({
  clip,
  currentTime,
  onUpdateClip,
  onSeek,
}: KeyframeEditorProps) {
  const padRef = useRef<SVGSVGElement | null>(null);
  const curveRef = useRef<SVGSVGElement | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [graphMode, setGraphMode] = useState<GraphMode>("path");

  const keyframes = useMemo(
    () => sortKeyframes(clip.keyframes || []),
    [clip.keyframes]
  );

  const keyframesRef = useRef<TransformKeyframe[]>(keyframes);
  useEffect(() => {
    keyframesRef.current = keyframes;
  }, [keyframes]);

  const rawLocal = currentTime - clip.start;
  const isPlayheadInClip = rawLocal >= -0.05 && rawLocal <= clip.duration + 0.05;
  const localTime = clamp(rawLocal, 0, Math.max(0.01, clip.duration));
  const safeDuration = Math.max(0.1, clip.duration);

  const activeKf = useMemo(() => {
    if (keyframes.length === 0) return null;
    return (
      keyframes.find((k) => Math.abs(k.time - localTime) <= 0.14) || null
    );
  }, [keyframes, localTime]);

  const currentValues = useMemo(
    () => interpolateClipTransform(clip, localTime),
    [clip, localTime]
  );

  const upsertKeyframeAtTime = (
    targetTime: number,
    override?: Partial<TransformKeyframe>,
    seedBoundaries = false
  ) => {
    const t = Number(clamp(targetTime, 0, safeDuration).toFixed(2));
    const list = keyframesRef.current;
    const interpolated = interpolateClipTransform(clip, t);

    if (list.length === 0 && seedBoundaries) {
      const baseScale = clip.scale ?? 1;
      const baseOx = clip.offsetX ?? 0;
      const baseOy = clip.offsetY ?? 0;
      const baseRot = clip.rotation ?? 0;
      const baseOp = clip.opacity ?? 1;
      const endT = Number(safeDuration.toFixed(2));

      const seeded: TransformKeyframe[] = [];
      if (t <= 0.12) {
        seeded.push({
          id: generateId("kf"),
          time: 0,
          scale: override?.scale ?? baseScale,
          offsetX: override?.offsetX ?? baseOx,
          offsetY: override?.offsetY ?? baseOy,
          rotation: override?.rotation ?? baseRot,
          opacity: override?.opacity ?? baseOp,
          easing: override?.easing ?? "ease-in-out",
        });
        seeded.push({
          id: generateId("kf"),
          time: endT,
          scale: baseScale,
          offsetX: baseOx,
          offsetY: baseOy,
          rotation: baseRot,
          opacity: baseOp,
          easing: "ease-in-out",
        });
      } else if (t >= endT - 0.12) {
        seeded.push({
          id: generateId("kf"),
          time: 0,
          scale: baseScale,
          offsetX: baseOx,
          offsetY: baseOy,
          rotation: baseRot,
          opacity: baseOp,
          easing: "ease-in-out",
        });
        seeded.push({
          id: generateId("kf"),
          time: endT,
          scale: override?.scale ?? baseScale,
          offsetX: override?.offsetX ?? baseOx,
          offsetY: override?.offsetY ?? baseOy,
          rotation: override?.rotation ?? baseRot,
          opacity: override?.opacity ?? baseOp,
          easing: override?.easing ?? "ease-in-out",
        });
      } else {
        seeded.push({
          id: generateId("kf"),
          time: 0,
          scale: baseScale,
          offsetX: baseOx,
          offsetY: baseOy,
          rotation: baseRot,
          opacity: baseOp,
          easing: "ease-in-out",
        });
        seeded.push({
          id: generateId("kf"),
          time: t,
          scale: Number((override?.scale ?? baseScale).toFixed(2)),
          offsetX: Math.round((override?.offsetX ?? baseOx) * 10) / 10,
          offsetY: Math.round((override?.offsetY ?? baseOy) * 10) / 10,
          rotation: Math.round(override?.rotation ?? baseRot),
          opacity: Number((override?.opacity ?? baseOp).toFixed(2)),
          easing: override?.easing ?? "ease-in-out",
        });
        seeded.push({
          id: generateId("kf"),
          time: endT,
          scale: baseScale,
          offsetX: baseOx,
          offsetY: baseOy,
          rotation: baseRot,
          opacity: baseOp,
          easing: "ease-in-out",
        });
      }
      const sorted = sortKeyframes(seeded);
      keyframesRef.current = sorted;
      onUpdateClip(clip.id, { keyframes: sorted });
      return;
    }

    const nearby = list.find((k) => Math.abs(k.time - t) <= 0.14);
    if (nearby) {
      const updated = sortKeyframes(
        list.map((k) =>
          k.id === nearby.id
            ? {
                ...k,
                scale: Number((override?.scale ?? interpolated.scale).toFixed(2)),
                offsetX: Math.round((override?.offsetX ?? interpolated.offsetX) * 10) / 10,
                offsetY: Math.round((override?.offsetY ?? interpolated.offsetY) * 10) / 10,
                rotation: Math.round(override?.rotation ?? interpolated.rotation),
                opacity: Number((override?.opacity ?? interpolated.opacity).toFixed(2)),
                easing: override?.easing ?? k.easing,
              }
            : k
        )
      );
      keyframesRef.current = updated;
      onUpdateClip(clip.id, { keyframes: updated });
      return;
    }

    const nextKf: TransformKeyframe = {
      id: generateId("kf"),
      time: t,
      scale: Number((override?.scale ?? interpolated.scale).toFixed(2)),
      offsetX: Math.round((override?.offsetX ?? interpolated.offsetX) * 10) / 10,
      offsetY: Math.round((override?.offsetY ?? interpolated.offsetY) * 10) / 10,
      rotation: Math.round(override?.rotation ?? interpolated.rotation),
      opacity: Number((override?.opacity ?? interpolated.opacity).toFixed(2)),
      easing: override?.easing ?? "ease-in-out",
    };
    const nextList = sortKeyframes([...list, nextKf]);
    keyframesRef.current = nextList;
    onUpdateClip(clip.id, { keyframes: nextList });
  };

  const upsertKeyframeAtPlayhead = (override?: Partial<TransformKeyframe>) => {
    upsertKeyframeAtTime(localTime, override, false);
  };

  const updateActiveOrStatic = (patch: Partial<TransformKeyframe>) => {
    if (keyframes.length > 0) {
      if (activeKf) {
        const updated = sortKeyframes(
          keyframes.map((k) => (k.id === activeKf.id ? { ...k, ...patch } : k))
        );
        keyframesRef.current = updated;
        onUpdateClip(clip.id, { keyframes: updated });
      } else {
        upsertKeyframeAtPlayhead(patch);
      }
      return;
    }
    onUpdateClip(clip.id, {
      scale: patch.scale ?? clip.scale,
      offsetX: patch.offsetX ?? clip.offsetX,
      offsetY: patch.offsetY ?? clip.offsetY,
      rotation: patch.rotation ?? clip.rotation,
      opacity: patch.opacity ?? clip.opacity,
    });
  };

  const deleteKeyframe = (id: string) => {
    const next = keyframes.filter((k) => k.id !== id);
    keyframesRef.current = next;
    onUpdateClip(clip.id, { keyframes: next });
  };

  const jumpPrev = () => {
    const prev = [...keyframes].reverse().find((k) => k.time < localTime - 0.14);
    if (prev) onSeek(clip.start + prev.time);
    else if (keyframes.length > 0) onSeek(clip.start + keyframes[0].time);
  };

  const jumpNext = () => {
    const next = keyframes.find((k) => k.time > localTime + 0.14);
    if (next) onSeek(clip.start + next.time);
    else if (keyframes.length > 0) onSeek(clip.start + keyframes[keyframes.length - 1].time);
  };

  const applyPreset = (kind: PresetKind) => {
    const d = Math.max(0.5, clip.duration);
    let preset: TransformKeyframe[] = [];
    let nextMode: GraphMode = graphMode;

    if (kind === "zoom-in") {
      preset = [
        { id: generateId("kf"), time: 0, scale: 1, offsetX: 0, offsetY: 0, rotation: 0, opacity: 1, easing: "ease-in-out" },
        { id: generateId("kf"), time: Number(d.toFixed(2)), scale: 1.35, offsetX: 0, offsetY: 0, rotation: 0, opacity: 1, easing: "ease-out" },
      ];
      nextMode = "scale";
    } else if (kind === "zoom-out") {
      preset = [
        { id: generateId("kf"), time: 0, scale: 1.45, offsetX: 0, offsetY: 0, rotation: 0, opacity: 1, easing: "ease-out" },
        { id: generateId("kf"), time: Number(d.toFixed(2)), scale: 1, offsetX: 0, offsetY: 0, rotation: 0, opacity: 1, easing: "ease-in-out" },
      ];
      nextMode = "scale";
    } else if (kind === "scale-pulse") {
      preset = [
        { id: generateId("kf"), time: 0, scale: 1, offsetX: 0, offsetY: 0, rotation: 0, opacity: 1, easing: "ease-in-out" },
        { id: generateId("kf"), time: Number((d * 0.25).toFixed(2)), scale: 1.24, offsetX: 0, offsetY: 0, rotation: 0, opacity: 1, easing: "ease-in-out" },
        { id: generateId("kf"), time: Number((d * 0.5).toFixed(2)), scale: 1, offsetX: 0, offsetY: 0, rotation: 0, opacity: 1, easing: "ease-in-out" },
        { id: generateId("kf"), time: Number((d * 0.75).toFixed(2)), scale: 1.24, offsetX: 0, offsetY: 0, rotation: 0, opacity: 1, easing: "ease-in-out" },
        { id: generateId("kf"), time: Number(d.toFixed(2)), scale: 1, offsetX: 0, offsetY: 0, rotation: 0, opacity: 1, easing: "ease-in-out" },
      ];
      nextMode = "scale";
    } else if (kind === "fade-io") {
      const fadeSpan = Math.min(0.8, d * 0.25);
      preset = [
        { id: generateId("kf"), time: 0, scale: clip.scale ?? 1, offsetX: clip.offsetX ?? 0, offsetY: clip.offsetY ?? 0, rotation: clip.rotation ?? 0, opacity: 0, easing: "ease-out" },
        { id: generateId("kf"), time: Number(fadeSpan.toFixed(2)), scale: clip.scale ?? 1, offsetX: clip.offsetX ?? 0, offsetY: clip.offsetY ?? 0, rotation: clip.rotation ?? 0, opacity: 1, easing: "linear" },
        { id: generateId("kf"), time: Number((d - fadeSpan).toFixed(2)), scale: clip.scale ?? 1, offsetX: clip.offsetX ?? 0, offsetY: clip.offsetY ?? 0, rotation: clip.rotation ?? 0, opacity: 1, easing: "ease-in" },
        { id: generateId("kf"), time: Number(d.toFixed(2)), scale: clip.scale ?? 1, offsetX: clip.offsetX ?? 0, offsetY: clip.offsetY ?? 0, rotation: clip.rotation ?? 0, opacity: 0, easing: "ease-in" },
      ];
      nextMode = "opacity";
    } else if (kind === "pop-in") {
      const settle = Math.min(0.65, d * 0.35);
      preset = [
        { id: generateId("kf"), time: 0, scale: 0.65, offsetX: 0, offsetY: 0, rotation: 0, opacity: 0, easing: "ease-out" },
        { id: generateId("kf"), time: Number((settle * 0.65).toFixed(2)), scale: 1.12, offsetX: 0, offsetY: 0, rotation: 0, opacity: 1, easing: "ease-in-out" },
        { id: generateId("kf"), time: Number(settle.toFixed(2)), scale: 1, offsetX: 0, offsetY: 0, rotation: 0, opacity: 1, easing: "linear" },
        { id: generateId("kf"), time: Number(d.toFixed(2)), scale: 1, offsetX: 0, offsetY: 0, rotation: 0, opacity: 1, easing: "ease-out" },
      ];
      nextMode = "opacity";
    } else if (kind === "pan-lr") {
      preset = [
        { id: generateId("kf"), time: 0, scale: 1.25, offsetX: -12, offsetY: 0, rotation: 0, opacity: 1, easing: "ease-in-out" },
        { id: generateId("kf"), time: Number(d.toFixed(2)), scale: 1.25, offsetX: 12, offsetY: 0, rotation: 0, opacity: 1, easing: "ease-in-out" },
      ];
      nextMode = "path";
    } else if (kind === "pop-focus") {
      preset = [
        { id: generateId("kf"), time: 0, scale: 0.92, offsetX: 0, offsetY: 0, rotation: 0, opacity: 0.65, easing: "ease-out" },
        { id: generateId("kf"), time: Number((d * 0.45).toFixed(2)), scale: 1.18, offsetX: 0, offsetY: -2, rotation: 0, opacity: 1, easing: "ease-in-out" },
        { id: generateId("kf"), time: Number(d.toFixed(2)), scale: 1.05, offsetX: 0, offsetY: 0, rotation: 0, opacity: 1, easing: "ease-out" },
      ];
      nextMode = "scale";
    } else {
      preset = [
        { id: generateId("kf"), time: 0, scale: 1.28, offsetX: -10, offsetY: -6, rotation: -1.5, opacity: 1, easing: "ease-in-out" },
        { id: generateId("kf"), time: Number(d.toFixed(2)), scale: 1.28, offsetX: 10, offsetY: 6, rotation: 1.5, opacity: 1, easing: "ease-in-out" },
      ];
      nextMode = "path";
    }

    keyframesRef.current = preset;
    onUpdateClip(clip.id, { keyframes: preset });
    setGraphMode(nextMode);
    onSeek(clip.start);
  };

  // Convert offsetX/offsetY (-50..50 typical visual pad) to SVG coordinates (160x90)
  const PAD_W = 160;
  const PAD_H = 90;
  const toSvgX = (ox: number) => PAD_W / 2 + (ox / 50) * (PAD_W * 0.44);
  const toSvgY = (oy: number) => PAD_H / 2 + (oy / 50) * (PAD_H * 0.44);
  const fromSvgX = (sx: number) =>
    clamp(Math.round((((sx - PAD_W / 2) / (PAD_W * 0.44)) * 50) * 2) / 2, -80, 80);
  const fromSvgY = (sy: number) =>
    clamp(Math.round((((sy - PAD_H / 2) / (PAD_H * 0.44)) * 50) * 2) / 2, -80, 80);

  const startPadDrag = (e: React.PointerEvent, kf: TransformKeyframe) => {
    e.stopPropagation();
    e.preventDefault();
    setDraggingId(kf.id);
    onSeek(clip.start + kf.time);

    const onMove = (me: PointerEvent) => {
      const svg = padRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const sx = ((me.clientX - rect.left) / rect.width) * PAD_W;
      const sy = ((me.clientY - rect.top) / rect.height) * PAD_H;
      const nextX = fromSvgX(sx);
      const nextY = fromSvgY(sy);
      const updated = sortKeyframes(
        keyframesRef.current.map((k) =>
          k.id === kf.id ? { ...k, offsetX: nextX, offsetY: nextY } : k
        )
      );
      keyframesRef.current = updated;
      onUpdateClip(clip.id, { keyframes: updated });
    };

    const onUp = () => {
      setDraggingId(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // Curve coordinate helpers (shared by Scale and Opacity curve editors)
  const isScaleCurve = graphMode === "scale";
  const curveMin = isScaleCurve ? SCALE_MIN : OPACITY_MIN;
  const curveMax = isScaleCurve ? SCALE_MAX : OPACITY_MAX;
  const curveStroke = isScaleCurve ? "#2dd4bf" : "#f59e0b";
  const curveFill = isScaleCurve ? "#14b8a6" : "#f59e0b";

  const timeToCurveX = (t: number) =>
    CURVE_PAD_LEFT + (clamp(t, 0, safeDuration) / safeDuration) * CURVE_PLOT_W;

  const valueToCurveY = (val: number) => {
    const ratio = (clamp(val, curveMin, curveMax) - curveMin) / (curveMax - curveMin);
    return CURVE_PAD_TOP + (1 - ratio) * CURVE_PLOT_H;
  };

  const clientToCurvePoint = (clientX: number, clientY: number) => {
    const svg = curveRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * CURVE_W;
    const sy = ((clientY - rect.top) / rect.height) * CURVE_H;
    const tRatio = clamp((sx - CURVE_PAD_LEFT) / CURVE_PLOT_W, 0, 1);
    const vRatio = clamp(1 - (sy - CURVE_PAD_TOP) / CURVE_PLOT_H, 0, 1);
    const rawTime = Number((tRatio * safeDuration).toFixed(2));
    const rawValue = curveMin + vRatio * (curveMax - curveMin);
    const roundedValue = isScaleCurve
      ? Number(clamp(rawValue, SCALE_MIN, SCALE_MAX).toFixed(2))
      : Number(clamp(rawValue, OPACITY_MIN, OPACITY_MAX).toFixed(2));
    return { time: rawTime, value: roundedValue };
  };

  const curveSamples = useMemo(() => {
    if (graphMode === "path") return { linePath: "", areaPath: "" };
    const steps = 48;
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * safeDuration;
      const tr = interpolateClipTransform(clip, t);
      const val = isScaleCurve ? tr.scale : tr.opacity;
      pts.push({ x: timeToCurveX(t), y: valueToCurveY(val) });
    }
    const linePath = pts
      .map((p, idx) => `${idx === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(" ");
    const baseY = (CURVE_PAD_TOP + CURVE_PLOT_H).toFixed(1);
    const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${baseY} L${pts[0].x.toFixed(1)},${baseY} Z`;
    return { linePath, areaPath };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip, graphMode, isScaleCurve, safeDuration, curveMin, curveMax]);

  const handleCurveBackgroundClick = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingId) return;
    const pt = clientToCurvePoint(e.clientX, e.clientY);
    if (!pt) return;
    const override: Partial<TransformKeyframe> = isScaleCurve
      ? { scale: pt.value }
      : { opacity: pt.value };
    upsertKeyframeAtTime(pt.time, override, true);
    onSeek(clip.start + pt.time);
  };

  const startCurveDrag = (e: React.PointerEvent, kf: TransformKeyframe) => {
    e.stopPropagation();
    e.preventDefault();
    setDraggingId(kf.id);
    onSeek(clip.start + kf.time);

    const activeProp: "scale" | "opacity" = isScaleCurve ? "scale" : "opacity";

    const onMove = (me: PointerEvent) => {
      const pt = clientToCurvePoint(me.clientX, me.clientY);
      if (!pt) return;
      const updated = sortKeyframes(
        keyframesRef.current.map((k) =>
          k.id === kf.id
            ? {
                ...k,
                time: pt.time,
                [activeProp]: pt.value,
              }
            : k
        )
      );
      keyframesRef.current = updated;
      onUpdateClip(clip.id, { keyframes: updated });
      onSeek(clip.start + pt.time);
    };

    const onUp = () => {
      setDraggingId(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const pathPoints = keyframes.map((k) => `${toSvgX(k.offsetX)},${toSvgY(k.offsetY)}`).join(" ");
  const playheadX = timeToCurveX(localTime);
  const playheadValue = isScaleCurve ? currentValues.scale : currentValues.opacity;
  const playheadY = valueToCurveY(playheadValue);

  const guideLines = isScaleCurve
    ? [
        { val: 2.5, label: "250%", dashed: false },
        { val: 1.0, label: "100%", dashed: true },
        { val: 0.4, label: "40%", dashed: false },
      ]
    : [
        { val: 1.0, label: "100%", dashed: false },
        { val: 0.5, label: "50%", dashed: true },
        { val: 0.0, label: "0%", dashed: false },
      ];

  return (
    <div className="space-y-2.5 pt-2.5 border-t border-[#242a33]">
      {/* Section Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Diamond className="w-3 h-3 text-[#2dd4bf] fill-[#14b8a6]/30 shrink-0" />
          <span className="text-[11px] font-semibold text-[#e6eaee] truncate">
            Motion Keyframes
          </span>
          {keyframes.length > 0 && (
            <span className="text-[10px] font-mono tabular-nums text-[#7d8794]">
              ({keyframes.length})
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            onClick={jumpPrev}
            disabled={keyframes.length === 0}
            title="Previous keyframe"
            className="p-1 rounded text-[#9ca6b3] hover:text-white hover:bg-[#242a33] disabled:opacity-30 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => upsertKeyframeAtPlayhead()}
            title={activeKf ? "Update keyframe at playhead" : "Add keyframe at playhead"}
            className={`px-1.5 py-0.5 rounded text-[10px] font-medium flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
              activeKf
                ? "bg-[#14b8a6] text-[#091211]"
                : "bg-[#232933] hover:bg-[#14b8a6]/25 text-[#2dd4bf] border border-[#14b8a6]/35"
            }`}
          >
            <Diamond className="w-2.5 h-2.5 fill-current" />
            {activeKf ? "Update" : "+ Key"}
          </button>
          <button
            onClick={jumpNext}
            disabled={keyframes.length === 0}
            title="Next keyframe"
            className="p-1 rounded text-[#9ca6b3] hover:text-white hover:bg-[#242a33] disabled:opacity-30 cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          {keyframes.length > 0 && (
            <button
              onClick={() => {
                keyframesRef.current = [];
                onUpdateClip(clip.id, { keyframes: [] });
              }}
              title="Clear all keyframes"
              className="p-1 rounded text-[#8b949e] hover:text-rose-400 hover:bg-[#242a33] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Mode Switcher: Motion Path / Scale Curve / Opacity Curve */}
      <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded bg-[#0c0f12] border border-[#252b34]">
        {([
          { id: "path", label: "Motion Path" },
          { id: "scale", label: "Scale" },
          { id: "opacity", label: "Opacity" },
        ] as Array<{ id: GraphMode; label: string }>).map((tab) => {
          const active = graphMode === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setGraphMode(tab.id)}
              className={`py-1 px-1 rounded text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? tab.id === "opacity"
                    ? "bg-[#f59e0b]/20 text-[#fbbf24] border border-[#f59e0b]/40"
                    : "bg-[#14b8a6]/20 text-[#2dd4bf] border border-[#14b8a6]/40"
                  : "text-[#8b949e] hover:text-[#dce2e8] border border-transparent"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Interactive Motion Path Pad OR Scale / Opacity Curve Graph */}
      <div className="rounded bg-[#111418] border border-[#252b34] p-1.5 space-y-1">
        <div className="flex items-center justify-between px-0.5 text-[10px] text-[#7d8794]">
          <span>
            {graphMode === "path"
              ? "Drag nodes to set XY path"
              : graphMode === "scale"
              ? "Click to add · drag scale curve"
              : "Click to add · drag opacity curve"}
          </span>
          <span
            className={`font-mono tabular-nums ${
              graphMode === "opacity" ? "text-[#fbbf24]" : "text-[#2dd4bf]"
            }`}
          >
            {graphMode === "path"
              ? isPlayheadInClip
                ? `${localTime.toFixed(2)}s`
                : `Clip ${clip.duration.toFixed(1)}s`
              : `${Math.round(playheadValue * 100)}%`}
          </span>
        </div>

        {graphMode === "path" ? (
          <svg
            ref={padRef}
            viewBox={`0 0 ${PAD_W} ${PAD_H}`}
            className="w-full h-auto block rounded bg-[#0c0f12] border border-[#20252d] touch-none select-none"
          >
            <line x1={PAD_W / 3} y1={0} x2={PAD_W / 3} y2={PAD_H} stroke="#1d222a" strokeWidth={0.7} />
            <line x1={(PAD_W * 2) / 3} y1={0} x2={(PAD_W * 2) / 3} y2={PAD_H} stroke="#1d222a" strokeWidth={0.7} />
            <line x1={0} y1={PAD_H / 3} x2={PAD_W} y2={PAD_H / 3} stroke="#1d222a" strokeWidth={0.7} />
            <line x1={0} y1={(PAD_H * 2) / 3} x2={PAD_W} y2={(PAD_H * 2) / 3} stroke="#1d222a" strokeWidth={0.7} />
            <rect
              x={PAD_W * 0.28}
              y={PAD_H * 0.28}
              width={PAD_W * 0.44}
              height={PAD_H * 0.44}
              fill="none"
              stroke="#2a313c"
              strokeWidth={0.8}
              strokeDasharray="2 2"
            />

            {keyframes.length >= 2 && (
              <polyline
                points={pathPoints}
                fill="none"
                stroke="#14b8a6"
                strokeWidth={1.5}
                strokeDasharray="3 2"
                opacity={0.85}
              />
            )}

            <circle
              cx={toSvgX(currentValues.offsetX)}
              cy={toSvgY(currentValues.offsetY)}
              r={3}
              fill="#f8fafc"
              opacity={0.85}
            />

            {keyframes.map((kf, i) => {
              const cx = toSvgX(kf.offsetX);
              const cy = toSvgY(kf.offsetY);
              const isActive = activeKf?.id === kf.id || draggingId === kf.id;
              return (
                <g
                  key={kf.id}
                  transform={`translate(${cx}, ${cy})`}
                  onPointerDown={(e) => startPadDrag(e, kf)}
                  className="cursor-move"
                >
                  <polygon
                    points="0,-5.5 5.5,0 0,5.5 -5.5,0"
                    fill={isActive ? "#2dd4bf" : "#f59e0b"}
                    stroke="#0b0d10"
                    strokeWidth={1}
                  />
                  <text
                    y={-8}
                    textAnchor="middle"
                    fontSize="6.5"
                    fill="#cbd5e1"
                    className="pointer-events-none font-mono"
                  >
                    {i + 1}
                  </text>
                </g>
              );
            })}
          </svg>
        ) : (
          <svg
            ref={curveRef}
            viewBox={`0 0 ${CURVE_W} ${CURVE_H}`}
            onPointerDown={handleCurveBackgroundClick}
            className="w-full h-auto block rounded bg-[#0c0f12] border border-[#20252d] touch-none select-none cursor-crosshair"
          >
            {/* Horizontal gridlines and labels */}
            {guideLines.map((g) => {
              const gy = valueToCurveY(g.val);
              return (
                <g key={g.label}>
                  <line
                    x1={CURVE_PAD_LEFT}
                    y1={gy}
                    x2={CURVE_W - CURVE_PAD_RIGHT}
                    y2={gy}
                    stroke={g.dashed ? "#323b49" : "#1d222a"}
                    strokeWidth={g.dashed ? 0.9 : 0.7}
                    strokeDasharray={g.dashed ? "3 2" : undefined}
                  />
                  <text
                    x={CURVE_PAD_LEFT - 4}
                    y={gy + 2.5}
                    textAnchor="end"
                    fontSize="6.5"
                    fill="#6e7987"
                    className="font-mono pointer-events-none"
                  >
                    {g.label}
                  </text>
                </g>
              );
            })}

            {/* Time axis ticks */}
            {[0, 0.5, 1].map((frac) => {
              const tx = CURVE_PAD_LEFT + frac * CURVE_PLOT_W;
              return (
                <g key={frac}>
                  <line
                    x1={tx}
                    y1={CURVE_PAD_TOP}
                    x2={tx}
                    y2={CURVE_PAD_TOP + CURVE_PLOT_H}
                    stroke="#181c23"
                    strokeWidth={0.6}
                  />
                  <text
                    x={tx}
                    y={CURVE_H - 4}
                    textAnchor={frac === 0 ? "start" : frac === 1 ? "end" : "middle"}
                    fontSize="6.5"
                    fill="#6e7987"
                    className="font-mono pointer-events-none"
                  >
                    {(frac * safeDuration).toFixed(1)}s
                  </text>
                </g>
              );
            })}

            {/* Sampled curve area & stroke */}
            <path d={curveSamples.areaPath} fill={curveFill} opacity={0.14} className="pointer-events-none" />
            <path
              d={curveSamples.linePath}
              fill="none"
              stroke={curveStroke}
              strokeWidth={1.6}
              strokeLinejoin="round"
              strokeLinecap="round"
              className="pointer-events-none"
            />

            {/* Live playhead vertical line & dot */}
            <line
              x1={playheadX}
              y1={CURVE_PAD_TOP}
              x2={playheadX}
              y2={CURVE_PAD_TOP + CURVE_PLOT_H}
              stroke="#e2e8f0"
              strokeWidth={0.9}
              strokeDasharray="2 2"
              opacity={isPlayheadInClip ? 0.75 : 0.3}
              className="pointer-events-none"
            />
            <circle
              cx={playheadX}
              cy={playheadY}
              r={2.8}
              fill="#f8fafc"
              stroke="#0b0d10"
              strokeWidth={0.8}
              className="pointer-events-none"
            />

            {/* Draggable diamond keyframe nodes */}
            {keyframes.map((kf) => {
              const cx = timeToCurveX(kf.time);
              const val = isScaleCurve ? kf.scale : kf.opacity;
              const cy = valueToCurveY(val);
              const isActive = activeKf?.id === kf.id || draggingId === kf.id;
              return (
                <g
                  key={kf.id}
                  transform={`translate(${cx}, ${cy})`}
                  onPointerDown={(e) => startCurveDrag(e, kf)}
                  className="cursor-grab active:cursor-grabbing"
                >
                  <circle r={7} fill="transparent" />
                  <polygon
                    points="0,-5 5,0 0,5 -5,0"
                    fill={isActive ? (isScaleCurve ? "#2dd4bf" : "#fbbf24") : "#0f141a"}
                    stroke={isScaleCurve ? "#2dd4bf" : "#f59e0b"}
                    strokeWidth={1.4}
                  />
                </g>
              );
            })}
          </svg>
        )}
      </div>

      {/* Motion Sliders */}
      <div className="space-y-2">
        <div className="space-y-0.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#8b949e]">Scale</span>
            <span className="font-mono tabular-nums text-[#dce2e8]">
              {Math.round(currentValues.scale * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={40}
            max={250}
            value={Math.round(currentValues.scale * 100)}
            onChange={(e) => updateActiveOrStatic({ scale: Number(e.target.value) / 100 })}
            className="nle-slider w-full"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-[#8b949e]">Pos X</span>
              <span className="font-mono tabular-nums text-[#dce2e8]">
                {currentValues.offsetX > 0 ? `+${currentValues.offsetX.toFixed(0)}` : currentValues.offsetX.toFixed(0)}%
              </span>
            </div>
            <input
              type="range"
              min={-60}
              max={60}
              step={1}
              value={Math.round(currentValues.offsetX)}
              onChange={(e) => updateActiveOrStatic({ offsetX: Number(e.target.value) })}
              className="nle-slider w-full"
            />
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-[#8b949e]">Pos Y</span>
              <span className="font-mono tabular-nums text-[#dce2e8]">
                {currentValues.offsetY > 0 ? `+${currentValues.offsetY.toFixed(0)}` : currentValues.offsetY.toFixed(0)}%
              </span>
            </div>
            <input
              type="range"
              min={-60}
              max={60}
              step={1}
              value={Math.round(currentValues.offsetY)}
              onChange={(e) => updateActiveOrStatic({ offsetY: Number(e.target.value) })}
              className="nle-slider w-full"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-[#8b949e]">Rotation</span>
              <span className="font-mono tabular-nums text-[#dce2e8]">
                {Math.round(currentValues.rotation)}°
              </span>
            </div>
            <input
              type="range"
              min={-180}
              max={180}
              value={Math.round(currentValues.rotation)}
              onChange={(e) => updateActiveOrStatic({ rotation: Number(e.target.value) })}
              className="nle-slider w-full"
            />
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-[#8b949e]">Opacity</span>
              <span className="font-mono tabular-nums text-[#dce2e8]">
                {Math.round(currentValues.opacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(currentValues.opacity * 100)}
              onChange={(e) => updateActiveOrStatic({ opacity: Number(e.target.value) / 100 })}
              className="nle-slider w-full"
            />
          </div>
        </div>

        {activeKf && (
          <label className="flex items-center justify-between gap-2 text-[11px] pt-0.5">
            <span className="text-[#8b949e]">Easing Curve</span>
            <select
              value={activeKf.easing}
              onChange={(e) => updateActiveOrStatic({ easing: e.target.value as KeyframeEasing })}
              className="bg-[#13161a] border border-[#2c333e] rounded px-2 py-0.5 text-[11px] text-white outline-none cursor-pointer"
            >
              {EASING_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>{opt.label}</option>
              ))}
            </select>
          </label>
        )}
      </div>

      {/* Quick Curve & Motion Presets */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          onClick={() => applyPreset("zoom-in")}
          className="px-2 py-1 rounded bg-[#20252d] hover:bg-[#2a313b] border border-[#2c333e] text-[10px] text-[#dce2e8] cursor-pointer"
        >
          Zoom In
        </button>
        <button
          onClick={() => applyPreset("zoom-out")}
          className="px-2 py-1 rounded bg-[#20252d] hover:bg-[#2a313b] border border-[#2c333e] text-[10px] text-[#dce2e8] cursor-pointer"
        >
          Zoom Out
        </button>
        <button
          onClick={() => applyPreset("fade-io")}
          className="px-2 py-1 rounded bg-[#20252d] hover:bg-[#2a313b] border border-[#f59e0b]/35 text-[10px] text-[#fbbf24] cursor-pointer"
        >
          Fade In/Out
        </button>
        <button
          onClick={() => applyPreset("pop-in")}
          className="px-2 py-1 rounded bg-[#20252d] hover:bg-[#2a313b] border border-[#f59e0b]/35 text-[10px] text-[#fbbf24] cursor-pointer"
        >
          Pop In
        </button>
        <button
          onClick={() => applyPreset("scale-pulse")}
          className="px-2 py-1 rounded bg-[#20252d] hover:bg-[#2a313b] border border-[#14b8a6]/35 text-[10px] text-[#2dd4bf] cursor-pointer"
        >
          Pulse Scale
        </button>
        <button
          onClick={() => applyPreset("pop-focus")}
          className="px-2 py-1 rounded bg-[#20252d] hover:bg-[#2a313b] border border-[#2c333e] text-[10px] text-[#dce2e8] cursor-pointer"
        >
          Pop Focus
        </button>
        <button
          onClick={() => applyPreset("pan-lr")}
          className="px-2 py-1 rounded bg-[#20252d] hover:bg-[#2a313b] border border-[#2c333e] text-[10px] text-[#dce2e8] cursor-pointer"
        >
          Pan L → R
        </button>
        <button
          onClick={() => applyPreset("diagonal")}
          className="px-2 py-1 rounded bg-[#20252d] hover:bg-[#2a313b] border border-[#2c333e] text-[10px] text-[#dce2e8] cursor-pointer"
        >
          Diagonal Drift
        </button>
      </div>

      {/* Compact Keyframe List */}
      {keyframes.length > 0 && (
        <div className="space-y-1 max-h-28 overflow-y-auto nle-scroll pr-0.5">
          {keyframes.map((kf) => {
            const isActive = activeKf?.id === kf.id;
            const hasOffset = Math.round(kf.offsetX) !== 0 || Math.round(kf.offsetY) !== 0;
            return (
              <div
                key={kf.id}
                onClick={() => onSeek(clip.start + kf.time)}
                className={`flex items-center justify-between gap-2 px-2 py-1 rounded text-[10px] border cursor-pointer transition-colors ${
                  isActive
                    ? "bg-[#14b8a6]/15 border-[#14b8a6]/60 text-white"
                    : "bg-[#13161a] border-[#252b33] text-[#b6bec8] hover:border-[#39414f]"
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0 font-mono tabular-nums">
                  <Diamond
                    className={`w-2.5 h-2.5 shrink-0 fill-current ${
                      isActive ? "text-[#2dd4bf]" : "text-[#f59e0b]"
                    }`}
                  />
                  <span>{kf.time.toFixed(2)}s</span>
                  <span className="text-[#7d8794]">·</span>
                  <span className="text-[#2dd4bf]">{Math.round(kf.scale * 100)}%</span>
                  <span className="text-[#7d8794]">·</span>
                  <span className="text-[#fbbf24]">α{Math.round(kf.opacity * 100)}%</span>
                  {hasOffset && (
                    <span className="text-[#7d8794] truncate">
                      ({Math.round(kf.offsetX)},{Math.round(kf.offsetY)})
                    </span>
                  )}
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteKeyframe(kf.id);
                  }}
                  title="Delete keyframe"
                  className="text-[#7d8794] hover:text-rose-400 p-0.5 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
