import { useMemo } from "react";
import { RotateCcw, SlidersHorizontal } from "lucide-react";
import {
  AudioCompressorPresetId,
  AudioCompressorSettings,
  AudioEqPresetId,
  AudioEqSettings,
  TimelineClip,
} from "../types/editor";
import {
  COMPRESSOR_PRESETS,
  DEFAULT_COMPRESSOR,
  DEFAULT_EQ,
  EQ_PRESETS,
  hasActiveMastering,
  sampleEqResponseDb,
} from "../lib/audioMastering";

interface AudioMasteringPanelProps {
  clip: TimelineClip;
  onUpdateClip: (id: string, patch: Partial<TimelineClip>) => void;
}

const EQ_W = 220;
const EQ_H = 66;

const COMP_W = 110;
const COMP_H = 64;

export function AudioMasteringPanel({ clip, onUpdateClip }: AudioMasteringPanelProps) {
  const eq: AudioEqSettings = clip.audioEq || DEFAULT_EQ;
  const comp: AudioCompressorSettings = clip.audioCompressor || DEFAULT_COMPRESSOR;
  const { hasEq, hasComp } = hasActiveMastering(clip);

  // Smooth logarithmic 3-band EQ SVG path (40Hz..18kHz, -12..+12 dB)
  const eqPath = useMemo(() => {
    const samples = 44;
    const minLog = Math.log10(40);
    const maxLog = Math.log10(18000);
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= samples; i++) {
      const norm = i / samples;
      const freq = Math.pow(10, minLog + norm * (maxLog - minLog));
      const db = Math.max(-12, Math.min(12, sampleEqResponseDb(eq, freq)));
      const x = norm * EQ_W;
      const y = EQ_H / 2 - (db / 12) * (EQ_H / 2 - 6);
      pts.push([x, y]);
    }
    const line = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    const fill = `${line} L${EQ_W},${EQ_H / 2} L0,${EQ_H / 2} Z`;
    return { line, fill };
  }, [eq]);

  // Transfer curve path for compressor (-60..0 dB input -> output)
  const compCurvePath = useMemo(() => {
    const pts: Array<[number, number]> = [];
    const steps = 24;
    for (let i = 0; i <= steps; i++) {
      const inDb = -60 + (i / steps) * 60;
      let outDb = inDb;
      if (comp.enabled && inDb > comp.threshold) {
        outDb = comp.threshold + (inDb - comp.threshold) / Math.max(1, comp.ratio);
      }
      if (comp.enabled) {
        outDb = Math.min(0, outDb + (comp.makeupGain || 0) * 0.65);
      }
      const x = ((inDb + 60) / 60) * COMP_W;
      const y = COMP_H - ((Math.max(-60, Math.min(0, outDb)) + 60) / 60) * COMP_H;
      pts.push([x, y]);
    }
    return pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  }, [comp]);

  const setEq = (patch: Partial<AudioEqSettings>) => {
    onUpdateClip(clip.id, { audioEq: { ...eq, ...patch } });
  };

  const setComp = (patch: Partial<AudioCompressorSettings>) => {
    onUpdateClip(clip.id, { audioCompressor: { ...comp, ...patch } });
  };

  const applyEqPreset = (id: AudioEqPresetId) => {
    const p = EQ_PRESETS.find((x) => x.id === id);
    if (!p) return;
    onUpdateClip(clip.id, {
      audioEq: { preset: p.id, lowGain: p.lowGain, midGain: p.midGain, highGain: p.highGain },
    });
  };

  const applyCompPreset = (id: AudioCompressorPresetId) => {
    const p = COMPRESSOR_PRESETS.find((x) => x.id === id);
    if (!p) return;
    onUpdateClip(clip.id, {
      audioCompressor: {
        enabled: p.enabled,
        preset: p.id,
        threshold: p.threshold,
        ratio: p.ratio,
        attack: p.attack,
        release: p.release,
        makeupGain: p.makeupGain,
      },
    });
  };

  const resetAll = () => {
    onUpdateClip(clip.id, {
      audioEq: DEFAULT_EQ,
      audioCompressor: DEFAULT_COMPRESSOR,
    });
  };

  return (
    <div className="space-y-3 pt-2.5 border-t border-[#242a33]">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#2dd4bf] shrink-0" />
          <span className="text-[11px] font-semibold text-[#e6eaee] truncate">
            Audio EQ & Compressor
          </span>
        </div>
        {(hasEq || hasComp) && (
          <button
            onClick={resetAll}
            title="Reset EQ and compressor"
            className="p-1 rounded text-[#8b949e] hover:text-white hover:bg-[#242a33] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* 3-Band EQ Curve */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[10px] text-[#8b949e]">
          <span>3-Band Equalizer</span>
          <span className="font-mono text-[#7d8794]">120Hz · 1.2k · 8k</span>
        </div>

        <div className="rounded bg-[#0d1014] border border-[#222830] p-1">
          <svg viewBox={`0 0 ${EQ_W} ${EQ_H}`} className="w-full h-auto block">
            <line x1={0} y1={EQ_H / 2} x2={EQ_W} y2={EQ_H / 2} stroke="#2a313c" strokeWidth={0.8} strokeDasharray="3 2" />
            <line x1={EQ_W * 0.25} y1={0} x2={EQ_W * 0.25} y2={EQ_H} stroke="#1a1f27" strokeWidth={0.6} />
            <line x1={EQ_W * 0.56} y1={0} x2={EQ_W * 0.56} y2={EQ_H} stroke="#1a1f27" strokeWidth={0.6} />
            <line x1={EQ_W * 0.85} y1={0} x2={EQ_W * 0.85} y2={EQ_H} stroke="#1a1f27" strokeWidth={0.6} />
            <path d={eqPath.fill} fill="#14b8a6" fillOpacity={0.18} />
            <path d={eqPath.line} fill="none" stroke="#2dd4bf" strokeWidth={1.7} strokeLinecap="round" />
          </svg>
        </div>

        {/* EQ Preset chips */}
        <div className="grid grid-cols-3 gap-1">
          {EQ_PRESETS.map((p) => {
            const active = eq.preset === p.id;
            return (
              <button
                key={p.id}
                onClick={() => applyEqPreset(p.id)}
                className={`px-1.5 py-1 rounded border text-[10px] truncate cursor-pointer transition-colors ${
                  active
                    ? "bg-[#14b8a6]/18 border-[#14b8a6]/70 text-[#2dd4bf]"
                    : "bg-[#1e232a] border-[#2c333e] text-[#cbd5e1] hover:bg-[#272d36]"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* 3 Band sliders */}
        <div className="space-y-1.5 pt-0.5">
          <DbSlider label="Low (120Hz)" value={eq.lowGain} onChange={(v) => setEq({ lowGain: v, preset: "flat" })} />
          <DbSlider label="Mid (1.2kHz)" value={eq.midGain} onChange={(v) => setEq({ midGain: v, preset: "flat" })} />
          <DbSlider label="High (8kHz)" value={eq.highGain} onChange={(v) => setEq({ highGain: v, preset: "flat" })} />
        </div>
      </div>

      {/* Dynamics Compressor */}
      <div className="space-y-2 pt-2 border-t border-[#222830]">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-[#dce2e8]">Dynamics Compressor</span>
          <label className="flex items-center gap-1.5 text-[10px] text-[#9ca6b3] cursor-pointer">
            <span>{comp.enabled ? "On" : "Off"}</span>
            <input
              type="checkbox"
              checked={comp.enabled}
              onChange={(e) => setComp({ enabled: e.target.checked, preset: e.target.checked ? (comp.preset === "off" ? "voiceover" : comp.preset) : "off" })}
              className="accent-[#14b8a6]"
            />
          </label>
        </div>

        {/* Compressor Preset Grid */}
        <div className="grid grid-cols-3 gap-1">
          {COMPRESSOR_PRESETS.map((p) => {
            const active = comp.preset === p.id;
            return (
              <button
                key={p.id}
                onClick={() => applyCompPreset(p.id)}
                className={`px-1.5 py-1 rounded border text-[10px] truncate cursor-pointer transition-colors ${
                  active
                    ? "bg-[#14b8a6]/18 border-[#14b8a6]/70 text-[#2dd4bf]"
                    : "bg-[#1e232a] border-[#2c333e] text-[#cbd5e1] hover:bg-[#272d36]"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Transfer curve + key numeric readouts */}
        <div className="grid grid-cols-[110px_1fr] gap-2.5 items-center pt-0.5">
          <div className="rounded bg-[#0d1014] border border-[#222830] p-1">
            <svg viewBox={`0 0 ${COMP_W} ${COMP_H}`} className="w-full h-auto block">
              <line x1={0} y1={COMP_H} x2={COMP_W} y2={0} stroke="#2a313c" strokeWidth={0.8} strokeDasharray="2 2" />
              <path
                d={compCurvePath}
                fill="none"
                stroke={comp.enabled ? "#f59e0b" : "#525c6a"}
                strokeWidth={1.7}
                strokeLinecap="round"
              />
            </svg>
          </div>
          <div className="space-y-1.5 text-[10px]">
            <div className="flex justify-between">
              <span className="text-[#8b949e]">Threshold</span>
              <span className="font-mono tabular-nums text-[#e6eaee]">{comp.threshold} dB</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8b949e]">Ratio</span>
              <span className="font-mono tabular-nums text-[#e6eaee]">{comp.ratio.toFixed(1)}:1</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8b949e]">Makeup</span>
              <span className="font-mono tabular-nums text-[#2dd4bf]">+{comp.makeupGain.toFixed(1)} dB</span>
            </div>
          </div>
        </div>

        {/* Compressor sliders */}
        <div className={`space-y-1.5 ${comp.enabled ? "" : "opacity-45"}`}>
          <RangeRow
            label="Threshold"
            display={`${comp.threshold} dB`}
            min={-48}
            max={0}
            step={1}
            value={comp.threshold}
            onChange={(v) => setComp({ enabled: true, threshold: v })}
          />
          <RangeRow
            label="Ratio"
            display={`${comp.ratio.toFixed(1)}:1`}
            min={1}
            max={12}
            step={0.5}
            value={comp.ratio}
            onChange={(v) => setComp({ enabled: true, ratio: v })}
          />
          <RangeRow
            label="Attack"
            display={`${Math.round(comp.attack * 1000)} ms`}
            min={1}
            max={100}
            step={1}
            value={Math.round(comp.attack * 1000)}
            onChange={(v) => setComp({ enabled: true, attack: v / 1000 })}
          />
          <RangeRow
            label="Release"
            display={`${Math.round(comp.release * 1000)} ms`}
            min={40}
            max={600}
            step={10}
            value={Math.round(comp.release * 1000)}
            onChange={(v) => setComp({ enabled: true, release: v / 1000 })}
          />
          <RangeRow
            label="Makeup Gain"
            display={`+${comp.makeupGain.toFixed(1)} dB`}
            min={0}
            max={12}
            step={0.5}
            value={comp.makeupGain}
            onChange={(v) => setComp({ enabled: true, makeupGain: v })}
          />
        </div>
      </div>
    </div>
  );
}

function DbSlider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between text-[10px]">
        <span className="text-[#8b949e]">{label}</span>
        <span className="font-mono tabular-nums text-[#dce2e8]">
          {value > 0 ? `+${value.toFixed(1)}` : value.toFixed(1)} dB
        </span>
      </div>
      <input
        type="range"
        min={-12}
        max={12}
        step={0.5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="nle-slider w-full"
      />
    </div>
  );
}

function RangeRow({
  label,
  display,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  display: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between text-[10px]">
        <span className="text-[#8b949e]">{label}</span>
        <span className="font-mono tabular-nums text-[#dce2e8]">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="nle-slider w-full"
      />
    </div>
  );
}
