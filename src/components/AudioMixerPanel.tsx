import { useEffect, useRef } from "react";
import {
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { TimelineClip, Track } from "../types/editor";
import {
  MIN_DB,
  MasterBusNodes,
  TrackBusNodes,
  computePeakAndRmsDb,
  dbToNormalized,
  formatDb,
  formatPan,
  linearToDb,
} from "../lib/audioMixer";

interface AudioMixerPanelProps {
  tracks: Track[];
  clips: TimelineClip[];
  isPlaying: boolean;
  masterVolume: number;
  masterMuted: boolean;
  trackBusNodesRef: React.MutableRefObject<Map<string, TrackBusNodes>>;
  masterBusRef: React.MutableRefObject<MasterBusNodes | null>;
  onUpdateTrack: (trackId: string, patch: Partial<Track>) => void;
  onMasterVolumeChange: (vol: number) => void;
  onToggleMasterMute: () => void;
  onResetAll: () => void;
  onAddAudioTrack: () => void;
  onClose: () => void;
}

const METER_SEGMENTS = 24;
const DB_TICKS = [
  { db: 3, label: "+3" },
  { db: 0, label: "0" },
  { db: -6, label: "-6" },
  { db: -12, label: "-12" },
  { db: -24, label: "-24" },
  { db: -48, label: "-48" },
];

function drawLedMeter(
  canvas: HTMLCanvasElement | null,
  levelDb: number,
  peakHoldDb: number,
  isMuted: boolean
) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const normLevel = isMuted ? 0 : dbToNormalized(levelDb);
  const normPeak = isMuted ? 0 : dbToNormalized(peakHoldDb);

  const gap = 2;
  const segH = Math.max(2, (h - gap * (METER_SEGMENTS - 1)) / METER_SEGMENTS);

  for (let i = 0; i < METER_SEGMENTS; i++) {
    const segFrac = (i + 1) / METER_SEGMENTS;
    const y = h - (i + 1) * segH - i * gap;
    const active = normLevel >= segFrac - 0.025;

    let color: string;
    if (segFrac > 0.89) {
      color = active ? "#f43f5e" : "#28181d"; // Clip / Hot red
    } else if (segFrac > 0.72) {
      color = active ? "#f59e0b" : "#272219"; // Amber caution
    } else if (segFrac > 0.5) {
      color = active ? "#2dd4bf" : "#182424"; // Optimal teal
    } else {
      color = active ? "#10b981" : "#15211e"; // Nominal emerald
    }

    ctx.fillStyle = color;
    ctx.fillRect(0, y, w, segH);
  }

  // Peak hold indicator line
  if (normPeak > 0.04) {
    const py = Math.max(0, Math.min(h - 2, h - normPeak * h));
    ctx.fillStyle = peakHoldDb >= -0.5 ? "#fda4af" : "#f8fafc";
    ctx.fillRect(0, py, w, 2);
  }
}

export function AudioMixerPanel({
  tracks,
  clips,
  isPlaying,
  masterVolume,
  masterMuted,
  trackBusNodesRef,
  masterBusRef,
  onUpdateTrack,
  onMasterVolumeChange,
  onToggleMasterMute,
  onResetAll,
  onAddAudioTrack,
  onClose,
}: AudioMixerPanelProps) {
  const audioTracks = tracks.filter((t) => t.kind === "audio");
  const hasSolo = audioTracks.some((t) => Boolean(t.solo));

  // Refs for 60fps LED canvas painting without React re-renders
  const trackCanvasRefs = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const trackPeakElRefs = useRef<Map<string, HTMLSpanElement>>(new Map());
  const trackClipElRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const masterCanvasLRef = useRef<HTMLCanvasElement | null>(null);
  const masterCanvasRRef = useRef<HTMLCanvasElement | null>(null);
  const masterPeakElRef = useRef<HTMLSpanElement | null>(null);
  const masterClipElRef = useRef<HTMLButtonElement | null>(null);

  const meterStateRef = useRef<{
    tracks: Map<string, { rms: number; hold: number; holdTime: number; clipped: boolean }>;
    masterL: { rms: number; hold: number; holdTime: number; clipped: boolean };
    masterR: { rms: number; hold: number; holdTime: number; clipped: boolean };
  }>({
    tracks: new Map(),
    masterL: { rms: MIN_DB, hold: MIN_DB, holdTime: 0, clipped: false },
    masterR: { rms: MIN_DB, hold: MIN_DB, holdTime: 0, clipped: false },
  });

  const tracksRef = useRef(audioTracks);
  tracksRef.current = audioTracks;
  const masterMutedRef = useRef(masterMuted);
  masterMutedRef.current = masterMuted;
  const hasSoloRef = useRef(hasSolo);
  hasSoloRef.current = hasSolo;

  useEffect(() => {
    let raf = 0;
    const buf = new Float32Array(new ArrayBuffer(256 * 4));
    const bufL = new Float32Array(new ArrayBuffer(256 * 4));
    const bufR = new Float32Array(new ArrayBuffer(256 * 4));

    const updateChannel = (
      state: { rms: number; hold: number; holdTime: number; clipped: boolean },
      targetRms: number,
      targetPeak: number,
      now: number
    ) => {
      // Fast attack, smooth ballistic decay
      if (targetRms > state.rms) {
        state.rms = state.rms + (targetRms - state.rms) * 0.65;
      } else {
        state.rms = Math.max(MIN_DB, state.rms - 1.35);
      }

      if (targetPeak >= state.hold) {
        state.hold = targetPeak;
        state.holdTime = now;
      } else if (now - state.holdTime > 1200) {
        state.hold = Math.max(MIN_DB, state.hold - 0.85);
      }

      if (targetPeak >= -0.4) {
        state.clipped = true;
      }
    };

    const tick = (now: number) => {
      const mState = meterStateRef.current;
      const busMap = trackBusNodesRef.current;
      const soloActive = hasSoloRef.current;

      for (const tr of tracksRef.current) {
        let st = mState.tracks.get(tr.id);
        if (!st) {
          st = { rms: MIN_DB, hold: MIN_DB, holdTime: 0, clipped: false };
          mState.tracks.set(tr.id, st);
        }

        const isEffMuted =
          masterMutedRef.current || tr.muted || (soloActive && !tr.solo);
        const bus = busMap.get(tr.id);

        if (isPlaying && bus && !isEffMuted) {
          const { peakDb, rmsDb } = computePeakAndRmsDb(bus.analyser, buf);
          // Slight visual headroom compensation so speech hits comfortable -12..-6 dB
          const visualRms = Math.min(3.5, Math.max(peakDb - 4, rmsDb + 4));
          updateChannel(st, visualRms, peakDb, now);
        } else {
          updateChannel(st, MIN_DB, MIN_DB, now);
        }

        const canvas = trackCanvasRefs.current.get(tr.id) || null;
        drawLedMeter(canvas, st.rms, st.hold, isEffMuted);

        const peakEl = trackPeakElRefs.current.get(tr.id);
        if (peakEl) {
          peakEl.textContent = formatDb(st.hold);
        }
        const clipEl = trackClipElRefs.current.get(tr.id);
        if (clipEl) {
          clipEl.style.opacity = st.clipped ? "1" : "0.22";
          clipEl.style.backgroundColor = st.clipped ? "#f43f5e" : "#3a4351";
        }
      }

      // Master stereo L/R meters
      const masterBus = masterBusRef.current;
      if (isPlaying && masterBus && !masterMutedRef.current) {
        const resL = computePeakAndRmsDb(masterBus.analyserL, bufL);
        const resR = computePeakAndRmsDb(masterBus.analyserR, bufR);
        updateChannel(mState.masterL, Math.min(3.5, Math.max(resL.peakDb - 4, resL.rmsDb + 4)), resL.peakDb, now);
        updateChannel(mState.masterR, Math.min(3.5, Math.max(resR.peakDb - 4, resR.rmsDb + 4)), resR.peakDb, now);
      } else {
        updateChannel(mState.masterL, MIN_DB, MIN_DB, now);
        updateChannel(mState.masterR, MIN_DB, MIN_DB, now);
      }

      drawLedMeter(masterCanvasLRef.current, mState.masterL.rms, mState.masterL.hold, masterMutedRef.current);
      drawLedMeter(masterCanvasRRef.current, mState.masterR.rms, mState.masterR.hold, masterMutedRef.current);

      const maxMasterHold = Math.max(mState.masterL.hold, mState.masterR.hold);
      if (masterPeakElRef.current) {
        masterPeakElRef.current.textContent = formatDb(maxMasterHold);
      }
      const mClipped = mState.masterL.clipped || mState.masterR.clipped;
      if (masterClipElRef.current) {
        masterClipElRef.current.style.opacity = mClipped ? "1" : "0.22";
        masterClipElRef.current.style.backgroundColor = mClipped ? "#f43f5e" : "#3a4351";
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, masterBusRef, trackBusNodesRef]);

  const clearTrackClip = (trackId: string) => {
    const st = meterStateRef.current.tracks.get(trackId);
    if (st) {
      st.clipped = false;
      st.hold = MIN_DB;
    }
  };

  const clearMasterClip = () => {
    meterStateRef.current.masterL.clipped = false;
    meterStateRef.current.masterR.clipped = false;
    meterStateRef.current.masterL.hold = MIN_DB;
    meterStateRef.current.masterR.hold = MIN_DB;
  };

  const masterDb = linearToDb(masterMuted ? 0 : masterVolume);

  return (
    <div className="shrink-0 bg-[#14171c] border-t border-[#2b323d] flex flex-col select-none">
      {/* Header */}
      <div className="h-8 px-3 border-b border-[#242a33] flex items-center justify-between gap-2 bg-[#181c22]">
        <div className="flex items-center gap-2 min-w-0">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#2dd4bf] shrink-0" />
          <span className="text-[11px] font-semibold text-[#e6eaee] truncate">
            Audio Mixer
          </span>
          <span className="text-[10px] font-mono tabular-nums text-[#7d8794]">
            {audioTracks.length} {audioTracks.length === 1 ? "track" : "tracks"}
          </span>
          {hasSolo && (
            <span className="text-[10px] font-medium text-[#fbbf24]">
              Solo Active
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={onAddAudioTrack}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#232933] hover:bg-[#2d3542] border border-[#313947] text-[10px] text-[#dce2e8] cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Audio Track
          </button>
          <button
            onClick={() => {
              onResetAll();
              clearMasterClip();
              meterStateRef.current.tracks.forEach((st) => {
                st.clipped = false;
                st.hold = MIN_DB;
              });
            }}
            title="Reset all track volumes, panning, and mute/solo"
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#20252d] hover:bg-[#2b323c] border border-[#2f3642] text-[10px] text-[#9ca6b3] hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-2.5 h-2.5" /> Reset
          </button>
          <button
            onClick={onClose}
            title="Close Audio Mixer"
            className="p-1 rounded text-[#8b949e] hover:text-white hover:bg-[#252b34] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Channel Strips + Master Bus */}
      <div className="flex items-stretch gap-0 min-h-0 overflow-x-auto nle-scroll px-3 py-2.5">
        {/* Track Channel Strips */}
        <div className="flex items-stretch gap-2 flex-1 min-w-0">
          {audioTracks.length === 0 ? (
            <div className="flex items-center justify-center flex-1 text-[11px] text-[#7d8794] px-6 py-8">
              No audio tracks yet. Click "+ Audio Track" to start mixing.
            </div>
          ) : (
            audioTracks.map((track) => {
              const vol = track.volume ?? 1;
              const pan = track.pan ?? 0;
              const db = linearToDb(track.muted ? 0 : vol);
              const clipCount = clips.filter((c) => c.trackId === track.id).length;
              const effectivelyDimmed = hasSolo && !track.solo;

              return (
                <div
                  key={track.id}
                  className={`w-[122px] shrink-0 rounded bg-[#101317] border px-2.5 py-2 flex flex-col gap-2 transition-colors ${
                    track.muted || effectivelyDimmed
                      ? "border-[#232830] opacity-75"
                      : track.solo
                      ? "border-[#f59e0b]/60"
                      : "border-[#262d37]"
                  }`}
                >
                  {/* Track Name + Clip Count + Clip LED */}
                  <div className="flex items-center justify-between gap-1 min-w-0">
                    <span
                      title={track.name}
                      className="text-[11px] font-semibold text-[#e2e8f0] truncate"
                    >
                      {track.name}
                    </span>
                    <button
                      ref={(el) => {
                        if (el) trackClipElRefs.current.set(track.id, el);
                        else trackClipElRefs.current.delete(track.id);
                      }}
                      onClick={() => clearTrackClip(track.id)}
                      title="Peak clip indicator (click to clear)"
                      className="w-2 h-2 rounded-full shrink-0 cursor-pointer transition-opacity"
                      style={{ backgroundColor: "#3a4351", opacity: 0.22 }}
                    />
                  </div>

                  {/* Pan Control */}
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[9px] font-mono tabular-nums">
                      <span className="text-[#7d8794]">PAN</span>
                      <span
                        className={
                          Math.abs(pan) >= 0.02 ? "text-[#2dd4bf]" : "text-[#9ca6b3]"
                        }
                      >
                        {formatPan(pan)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.05}
                      value={pan}
                      onDoubleClick={() => onUpdateTrack(track.id, { pan: 0 })}
                      onChange={(e) =>
                        onUpdateTrack(track.id, { pan: Number(e.target.value) })
                      }
                      title="Stereo pan (double-click to center)"
                      className="nle-slider w-full"
                    />
                  </div>

                  {/* Vertical Meter + dB Scale + Fader */}
                  <div className="flex items-center justify-center gap-2 h-[108px] py-0.5">
                    {/* Live Segmented LED Meter */}
                    <div className="h-full flex items-center gap-1">
                      <div className="h-full flex flex-col justify-between text-[8px] font-mono tabular-nums text-[#5b6573] text-right leading-none pr-0.5">
                        {DB_TICKS.map((t) => (
                          <span key={t.label}>{t.label}</span>
                        ))}
                      </div>
                      <canvas
                        ref={(el) => {
                          if (el) trackCanvasRefs.current.set(track.id, el);
                          else trackCanvasRefs.current.delete(track.id);
                        }}
                        width={10}
                        height={98}
                        className="w-[10px] h-full rounded-[2px] bg-[#0a0c0f] border border-[#1f252e]"
                      />
                    </div>

                    {/* Vertical Volume Fader */}
                    <div className="h-full flex items-center justify-center w-6 relative">
                      <input
                        type="range"
                        min={0}
                        max={1.5}
                        step={0.01}
                        value={vol}
                        onDoubleClick={() => onUpdateTrack(track.id, { volume: 1 })}
                        onChange={(e) =>
                          onUpdateTrack(track.id, { volume: Number(e.target.value) })
                        }
                        title={`${track.name} Volume (${formatDb(db)} dB) — double-click to reset to 0 dB`}
                        className="nle-slider w-[96px] -rotate-90 origin-center cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Gain & Peak Hold Readouts */}
                  <div className="flex items-center justify-between text-[9px] font-mono tabular-nums border-t border-[#1e232b] pt-1">
                    <span className="text-[#dce2e8] font-medium">
                      {formatDb(db)}
                    </span>
                    <span
                      ref={(el) => {
                        if (el) trackPeakElRefs.current.set(track.id, el);
                        else trackPeakElRefs.current.delete(track.id);
                      }}
                      title="Peak hold dB"
                      className="text-[#7d8794]"
                    >
                      -∞
                    </span>
                  </div>

                  {/* Mute / Solo / Clip Count */}
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() =>
                        onUpdateTrack(track.id, { muted: !track.muted })
                      }
                      title={track.muted ? "Unmute track" : "Mute track"}
                      className={`flex-1 py-0.5 rounded text-[10px] font-semibold border cursor-pointer transition-colors ${
                        track.muted
                          ? "bg-rose-500/90 border-rose-400 text-white"
                          : "bg-[#1a1f26] border-[#2c3440] text-[#9ca6b3] hover:text-white"
                      }`}
                    >
                      M
                    </button>
                    <button
                      onClick={() =>
                        onUpdateTrack(track.id, { solo: !track.solo })
                      }
                      title={track.solo ? "Disable solo" : "Solo track"}
                      className={`flex-1 py-0.5 rounded text-[10px] font-semibold border cursor-pointer transition-colors ${
                        track.solo
                          ? "bg-[#f59e0b] border-[#fbbf24] text-[#0b0d10]"
                          : "bg-[#1a1f26] border-[#2c3440] text-[#9ca6b3] hover:text-white"
                      }`}
                    >
                      S
                    </button>
                    <span
                      title={`${clipCount} clip${clipCount === 1 ? "" : "s"}`}
                      className="px-1 text-[9px] font-mono tabular-nums text-[#677281]"
                    >
                      {clipCount}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Master Stereo Output Bus */}
        <div className="pl-3 ml-2 border-l border-[#29313d] flex shrink-0">
          <div className="w-[126px] rounded bg-[#0d1014] border border-[#14b8a6]/35 px-2.5 py-2 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold text-[#2dd4bf]">
                Master Out
              </span>
              <button
                ref={masterClipElRef}
                onClick={clearMasterClip}
                title="Master peak clip indicator (click to clear)"
                className="w-2 h-2 rounded-full shrink-0 cursor-pointer transition-opacity"
                style={{ backgroundColor: "#3a4351", opacity: 0.22 }}
              />
            </div>

            <div className="flex items-center justify-between text-[9px] font-mono tabular-nums text-[#7d8794]">
              <span>STEREO</span>
              <span className="text-[#9ca6b3]">L / R</span>
            </div>

            {/* Dual Stereo L/R LED Meters + Master Fader */}
            <div className="flex items-center justify-center gap-2 h-[108px] py-0.5">
              <div className="h-full flex items-center gap-1">
                <div className="h-full flex flex-col justify-between text-[8px] font-mono tabular-nums text-[#5b6573] text-right leading-none pr-0.5">
                  {DB_TICKS.map((t) => (
                    <span key={t.label}>{t.label}</span>
                  ))}
                </div>
                <div className="flex items-center gap-0.5 h-full">
                  <canvas
                    ref={masterCanvasLRef}
                    width={9}
                    height={98}
                    className="w-[9px] h-full rounded-[2px] bg-[#07090b] border border-[#1f252e]"
                  />
                  <canvas
                    ref={masterCanvasRRef}
                    width={9}
                    height={98}
                    className="w-[9px] h-full rounded-[2px] bg-[#07090b] border border-[#1f252e]"
                  />
                </div>
              </div>

              <div className="h-full flex items-center justify-center w-6 relative">
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.01}
                  value={masterVolume}
                  onDoubleClick={() => onMasterVolumeChange(1)}
                  onChange={(e) => onMasterVolumeChange(Number(e.target.value))}
                  title={`Master Volume (${formatDb(masterDb)} dB) — double-click to reset`}
                  className="nle-slider w-[96px] -rotate-90 origin-center cursor-pointer"
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-[9px] font-mono tabular-nums border-t border-[#1e232b] pt-1">
              <span className="text-[#2dd4bf] font-medium">
                {formatDb(masterDb)}
              </span>
              <span ref={masterPeakElRef} title="Master peak hold dB" className="text-[#7d8794]">
                -∞
              </span>
            </div>

            <button
              onClick={onToggleMasterMute}
              className={`w-full py-0.5 rounded text-[10px] font-semibold border flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                masterMuted
                  ? "bg-rose-500/90 border-rose-400 text-white"
                  : "bg-[#192027] border-[#2c3440] text-[#dce2e8] hover:border-[#14b8a6]/60"
              }`}
            >
              {masterMuted ? (
                <>
                  <VolumeX className="w-3 h-3" /> Muted
                </>
              ) : (
                <>
                  <Volume2 className="w-3 h-3" /> Live
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
