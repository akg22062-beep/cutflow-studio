import { useMemo, useRef, useState } from "react";
import { Gauge, RotateCcw, Trash2 } from "lucide-react";
import { SpeedRampPoint, TimelineClip, generateId } from "../types/editor";
import { sampleSpeedAtProgress } from "../lib/renderer";

interface SpeedRampEditorProps {
  clip: TimelineClip;
  currentTime: number;
  onUpdateClip: (id: string, patch: Partial<TimelineClip>) => void;
  onSeek: (t: number) => void;
}

const SVG_W = 220;
const SVG_H = 104;
const PAD_X = 10;
const PAD_Y = 10;
const INNER_W = SVG_W - PAD_X * 2;
const INNER_H = SVG_H - PAD_Y * 2;

const MIN_SPEED = 0.25;
const MAX_SPEED = 4.0;

function speedToY(speed: number): number {
  // Non-linear scale gives generous vertical room for 0.25x..1.5x slow-mo precision
  const norm = (Math.log2(Math.max(MIN_SPEED, Math.min(MAX_SPEED, speed))) - Math.log2(MIN_SPEED)) /
    (Math.log2(MAX_SPEED) - Math.log2(MIN_SPEED));
  return PAD_Y + (1 - norm) * INNER_H;
}

function yToSpeed(y: number): number {
  const norm = Math.max(0, Math.min(1, 1 - (y - PAD_Y) / INNER_H));
  const raw = Math.pow(2, Math.log2(MIN_SPEED) + norm * (Math.log2(MAX_SPEED) - Math.log2(MIN_SPEED)));
  return Math.round(raw * 20) / 20;
}

function progressToX(p: number): number {
  return PAD_X + Math.max(0, Math.min(1, p)) * INNER_W;
}

function xToProgress(x: number): number {
  return Math.max(0, Math.min(1, Math.round(((x - PAD_X) / INNER_W) * 100) / 100));
}

function sortPoints(list: SpeedRampPoint[]): SpeedRampPoint[] {
  return [...list].sort((a, b) => a.progress - b.progress);
}

const SPEED_PRESETS: Array<{ id: string; label: string; points: Array<[number, number]> }> = [
  { id: "uniform", label: "1× Normal", points: [] },
  {
    id: "montage",
    label: "Montage",
    points: [
      [0, 1.0],
      [0.25, 2.5],
      [0.5, 0.5],
      [0.75, 2.8],
      [1, 1.0],
    ],
  },
  {
    id: "hero",
    label: "Hero Slow",
    points: [
      [0, 2.2],
      [0.32, 0.4],
      [0.68, 0.4],
      [1, 2.2],
    ],
  },
  {
    id: "bullet",
    label: "Bullet Time",
    points: [
      [0, 1.2],
      [0.25, 0.3],
      [0.55, 0.3],
      [0.85, 3.2],
      [1, 1.0],
    ],
  },
  {
    id: "flash",
    label: "Fast Out",
    points: [
      [0, 0.85],
      [0.65, 1.0],
      [1, 3.6],
    ],
  },
  {
    id: "jump-in",
    label: "Fast In",
    points: [
      [0, 3.5],
      [0.35, 1.0],
      [1, 0.8],
    ],
  },
];

export function SpeedRampEditor({
  clip,
  currentTime,
  onUpdateClip,
  onSeek,
}: SpeedRampEditorProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [activePointId, setActivePointId] = useState<string | null>(null);

  const points = useMemo(() => sortPoints(clip.speedRamp || []), [clip.speedRamp]);
  const hasRamp = points.length > 0;

  const clipProgress = Math.max(0, Math.min(1, (currentTime - clip.start) / Math.max(0.01, clip.duration)));
  const currentSpeed = sampleSpeedAtProgress(clip, clipProgress);

  // Sample smooth curve path across 44 points for crisp visual representation
  const curveCoords = useMemo(() => {
    const samples = 44;
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= samples; i++) {
      const p = i / samples;
      const spd = sampleSpeedAtProgress(clip, p);
      pts.push([progressToX(p), speedToY(spd)]);
    }
    return pts;
  }, [clip]);

  const strokePath = curveCoords
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");

  const areaPath = `${strokePath} L${progressToX(1).toFixed(1)},${(PAD_Y + INNER_H).toFixed(1)} L${progressToX(0).toFixed(1)},${(PAD_Y + INNER_H).toFixed(1)} Z`;

  const applyPreset = (raw: Array<[number, number]>) => {
    if (raw.length === 0) {
      onUpdateClip(clip.id, { speedRamp: [], speed: 1 });
      setActivePointId(null);
      return;
    }
    const next = raw.map(([progress, speed]) => ({
      id: generateId("sp"),
      progress,
      speed,
    }));
    onUpdateClip(clip.id, { speedRamp: next });
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (draggingId) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const sy = ((e.clientY - rect.top) / rect.height) * SVG_H;
    const progress = xToProgress(sx);
    const speed = yToSpeed(sy);

    // Seed boundary anchors automatically if adding the very first ramp point
    let nextList: SpeedRampPoint[] = [...points];
    if (nextList.length === 0) {
      const base = Math.max(0.25, Math.min(4, clip.speed || 1));
      nextList = [
        { id: generateId("sp"), progress: 0, speed: base },
        { id: generateId("sp"), progress: 1, speed: base },
      ];
    }

    const existingNear = nextList.find((p) => Math.abs(p.progress - progress) < 0.05);
    if (existingNear) {
      nextList = nextList.map((p) => (p.id === existingNear.id ? { ...p, speed } : p));
      setActivePointId(existingNear.id);
    } else {
      const added: SpeedRampPoint = { id: generateId("sp"), progress, speed };
      nextList.push(added);
      setActivePointId(added.id);
    }

    onUpdateClip(clip.id, { speedRamp: sortPoints(nextList) });
    onSeek(clip.start + progress * clip.duration);
  };

  const startNodeDrag = (e: React.PointerEvent, pt: SpeedRampPoint) => {
    e.stopPropagation();
    e.preventDefault();
    setDraggingId(pt.id);
    setActivePointId(pt.id);

    const onMove = (me: PointerEvent) => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const sx = ((me.clientX - rect.left) / rect.width) * SVG_W;
      const sy = ((me.clientY - rect.top) / rect.height) * SVG_H;
      const nextP = xToProgress(sx);
      const nextSpeed = yToSpeed(sy);
      onUpdateClip(clip.id, {
        speedRamp: sortPoints(
          (clip.speedRamp || []).map((p) =>
            p.id === pt.id ? { ...p, progress: nextP, speed: nextSpeed } : p
          )
        ),
      });
      onSeek(clip.start + nextP * clip.duration);
    };

    const onUp = () => {
      setDraggingId(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const deletePoint = (id: string) => {
    const next = points.filter((p) => p.id !== id);
    onUpdateClip(clip.id, { speedRamp: next.length >= 2 ? next : [] });
    if (activePointId === id) setActivePointId(null);
  };

  return (
    <div className="space-y-2.5 pt-2.5 border-t border-[#242a33]">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Gauge className="w-3.5 h-3.5 text-[#2dd4bf] shrink-0" />
          <span className="text-[11px] font-semibold text-[#e6eaee] truncate">
            Speed Ramp Curve
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono tabular-nums text-[11px] text-[#2dd4bf]">
            {currentSpeed.toFixed(2)}×
          </span>
          {hasRamp && (
            <button
              onClick={() => applyPreset([])}
              title="Reset speed curve to 1×"
              className="p-1 rounded text-[#8b949e] hover:text-white hover:bg-[#242a33] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive SVG Curve Graph */}
      <div className="rounded bg-[#111418] border border-[#252b34] p-1.5 space-y-1">
        <div className="flex items-center justify-between px-0.5 text-[10px] text-[#7d8794]">
          <span>Click to add · drag points</span>
          <span className="font-mono">0.25× – 4×</span>
        </div>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          onClick={handleSvgClick}
          className="w-full h-auto block rounded bg-[#0c0f12] border border-[#20252d] cursor-crosshair select-none touch-none"
        >
          {/* Horizontal guide lines */}
          {[4, 2, 1, 0.5, 0.25].map((spd) => {
            const y = speedToY(spd);
            const isBase = spd === 1;
            return (
              <g key={spd}>
                <line
                  x1={PAD_X}
                  y1={y}
                  x2={PAD_X + INNER_W}
                  y2={y}
                  stroke={isBase ? "#38414e" : "#1a1f26"}
                  strokeWidth={isBase ? 0.9 : 0.6}
                  strokeDasharray={isBase ? "3 2" : undefined}
                />
                <text
                  x={PAD_X + 2}
                  y={y - 2}
                  fontSize="6"
                  fill={isBase ? "#94a3b8" : "#515b69"}
                  className="pointer-events-none font-mono"
                >
                  {spd}×
                </text>
              </g>
            );
          })}

          {/* Shaded area under curve */}
          <path d={areaPath} fill="#14b8a6" fillOpacity={0.14} />

          {/* Smooth speed curve */}
          <path d={strokePath} fill="none" stroke="#2dd4bf" strokeWidth={1.8} strokeLinecap="round" />

          {/* Playhead line */}
          <line
            x1={progressToX(clipProgress)}
            y1={PAD_Y - 2}
            x2={progressToX(clipProgress)}
            y2={PAD_Y + INNER_H + 2}
            stroke="#f8fafc"
            strokeWidth={0.9}
            opacity={0.75}
          />
          <circle
            cx={progressToX(clipProgress)}
            cy={speedToY(currentSpeed)}
            r={2.8}
            fill="#f8fafc"
          />

          {/* Draggable curve anchor dots */}
          {points.map((pt) => {
            const cx = progressToX(pt.progress);
            const cy = speedToY(pt.speed);
            const isActive = activePointId === pt.id || draggingId === pt.id;
            return (
              <circle
                key={pt.id}
                cx={cx}
                cy={cy}
                r={isActive ? 5 : 4}
                fill={isActive ? "#f59e0b" : "#14b8a6"}
                stroke="#090c10"
                strokeWidth={1.2}
                onPointerDown={(e) => startNodeDrag(e, pt)}
                onClick={(e) => e.stopPropagation()}
                className="cursor-grab active:cursor-grabbing"
              />
            );
          })}
        </svg>
      </div>

      {/* Uniform base speed fallback slider when no ramp curve is active */}
      {!hasRamp && (
        <div className="space-y-0.5">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-[#8b949e]">Uniform Speed</span>
            <span className="font-mono tabular-nums text-[#dce2e8]">
              {Math.round((clip.speed || 1) * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={25}
            max={400}
            step={5}
            value={Math.round((clip.speed || 1) * 100)}
            onChange={(e) => onUpdateClip(clip.id, { speed: Number(e.target.value) / 100 })}
            className="nle-slider w-full"
          />
        </div>
      )}

      {/* Cinema speed ramp presets */}
      <div className="grid grid-cols-3 gap-1">
        {SPEED_PRESETS.map((preset) => (
          <button
            key={preset.id}
            onClick={() => applyPreset(preset.points)}
            className="px-1.5 py-1 rounded bg-[#20252d] hover:bg-[#2a313b] border border-[#2c333e] text-[10px] text-[#dce2e8] cursor-pointer whitespace-nowrap truncate"
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Compact point list */}
      {hasRamp && (
        <div className="space-y-1 max-h-24 overflow-y-auto nle-scroll pr-0.5">
          {points.map((pt) => {
            const isAct = activePointId === pt.id;
            const sec = pt.progress * clip.duration;
            return (
              <div
                key={pt.id}
                onClick={() => {
                  setActivePointId(pt.id);
                  onSeek(clip.start + sec);
                }}
                className={`flex items-center justify-between gap-2 px-2 py-0.5 rounded text-[10px] border cursor-pointer ${
                  isAct
                    ? "bg-[#f59e0b]/15 border-[#f59e0b]/60 text-white"
                    : "bg-[#13161a] border-[#252b33] text-[#b6bec8] hover:border-[#39414f]"
                }`}
              >
                <span className="font-mono tabular-nums">
                  {sec.toFixed(2)}s · {pt.speed.toFixed(2)}×
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    deletePoint(pt.id);
                  }}
                  title="Remove speed point"
                  className="text-[#7d8794] hover:text-rose-400 p-0.5 cursor-pointer"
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
