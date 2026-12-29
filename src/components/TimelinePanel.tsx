import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftToLine,
  Captions,
  Copy,
  Eye,
  EyeOff,
  Film,
  Lock,
  Magnet,
  Mic,
  MousePointer2,
  Music,
  Plus,
  Redo2,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
  Maximize2,
} from "lucide-react";
import { MediaAsset, TimelineClip, Track, formatRulerTime } from "../types/editor";
import { sampleSpeedAtProgress } from "../lib/renderer";
import { extractVideoFilmstrip, getCachedFilmstrip } from "../lib/videoThumbs";
import { hasActiveMastering } from "../lib/audioMastering";

export type TimelineDropPayload =
  | { type: "asset"; assetId: string }
  | { type: "scene"; theme: string; name: string; duration: number }
  | { type: "audio"; item: Record<string, unknown> }
  | { type: "title"; preset: Record<string, unknown> }
  | { type: "sticker"; sticker: { id: string; name: string } }
  | { type: "transition"; transition: string; duration: number };

interface TimelinePanelProps {
  tracks: Track[];
  clips: TimelineClip[];
  assets: MediaAsset[];
  selectedClipId: string | null;
  currentTime: number;
  totalDuration: number;
  zoomPxPerSec: number;
  snapEnabled: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onZoomChange: (z: number) => void;
  onFitTimeline: () => void;
  onToggleSnap: () => void;
  onSeek: (t: number) => void;
  onSelectClip: (clipId: string | null) => void;
  onMoveOrResizeClip: (id: string, nextStart: number, nextDuration: number) => void;
  onCommitClipDrag: () => void;
  onUpdateClipFade: (id: string, patch: { fadeIn?: number; fadeOut?: number }) => void;
  onDropItemToTrack: (payload: TimelineDropPayload, trackId: string, time: number) => void;
  onCloseGaps: () => void;
  onSplit: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onQuickAddTitle: () => void;
  onOpenAIStudio: (tab: "script" | "builder" | "text2video") => void;
  onOpenVoiceover: () => void;
  onOpenRecorder: (mode: "screen" | "webcam" | "mic") => void;
  onOpenCaptions: () => void;
  mixerOpen?: boolean;
  onToggleMixer?: () => void;
  onToggleTrackProp: (trackId: string, prop: "muted" | "locked" | "hidden" | "solo") => void;
  onAddTrack: (kind: "video" | "audio") => void;
}

type DragState = {
  clipId: string;
  mode: "move" | "trim-right" | "trim-left";
  originX: number;
  origStart: number;
  origDuration: number;
};

export function TimelinePanel({
  tracks,
  clips,
  assets,
  selectedClipId,
  currentTime,
  totalDuration,
  zoomPxPerSec,
  snapEnabled,
  canUndo,
  canRedo,
  onZoomChange,
  onFitTimeline,
  onToggleSnap,
  onSeek,
  onSelectClip,
  onMoveOrResizeClip,
  onCommitClipDrag,
  onUpdateClipFade,
  onDropItemToTrack,
  onCloseGaps,
  onSplit,
  onDelete,
  onDuplicate,
  onUndo,
  onRedo,
  onQuickAddTitle,
  onOpenAIStudio,
  onOpenVoiceover,
  onOpenRecorder,
  onOpenCaptions,
  mixerOpen,
  onToggleMixer,
  onToggleTrackProp,
  onAddTrack,
}: TimelinePanelProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [addTrackOpen, setAddTrackOpen] = useState(false);
  const [dropTrackId, setDropTrackId] = useState<string | null>(null);
  const [filmstrips, setFilmstrips] = useState<Record<string, string[]>>({});

  // Lazily extract filmstrip thumbnails for video assets placed on the timeline
  useEffect(() => {
    let active = true;
    const videoAssetIds = new Set(
      clips.filter((c) => c.kind === "video" && c.assetId).map((c) => c.assetId!)
    );
    videoAssetIds.forEach((assetId) => {
      if (filmstrips[assetId]) return;
      const cached = getCachedFilmstrip(assetId);
      if (cached) {
        setFilmstrips((prev) => ({ ...prev, [assetId]: cached }));
        return;
      }
      const asset = assets.find((a) => a.id === assetId);
      if (asset?.type === "video" && asset.url) {
        extractVideoFilmstrip(assetId, asset.url, 5).then((frames) => {
          if (active && frames.length > 0) {
            setFilmstrips((prev) => ({ ...prev, [assetId]: frames }));
          }
        });
      }
    });
    return () => {
      active = false;
    };
  }, [clips, assets, filmstrips]);

  const timelineSpan = Math.max(60, Math.ceil((totalDuration + 15) / 10) * 10);
  const canvasWidth = Math.max(820, timelineSpan * zoomPxPerSec);

  const tickStep = zoomPxPerSec >= 35 ? 2 : zoomPxPerSec >= 18 ? 5 : 10;
  const ticks: number[] = [];
  for (let s = 0; s <= timelineSpan; s += tickStep) {
    ticks.push(s);
  }

  const snapValue = (val: number, ignoreId: string): number => {
    if (!snapEnabled) return val;
    const threshold = 7 / zoomPxPerSec;
    if (Math.abs(val - currentTime) < threshold) return currentTime;
    if (Math.abs(val) < threshold) return 0;
    for (const c of clips) {
      if (c.id === ignoreId) continue;
      if (Math.abs(val - c.start) < threshold) return c.start;
      if (Math.abs(val - (c.start + c.duration)) < threshold) return c.start + c.duration;
    }
    return val;
  };

  const handleRulerPointer = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const t = Math.max(0, x / zoomPxPerSec);
    onSeek(t);

    const onMove = (me: MouseEvent) => {
      const mx = Math.max(0, me.clientX - rect.left);
      onSeek(mx / zoomPxPerSec);
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const startClipDrag = (
    e: React.MouseEvent,
    clip: TimelineClip,
    mode: DragState["mode"]
  ) => {
    const track = tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) return;
    e.stopPropagation();
    onSelectClip(clip.id);
    const st: DragState = {
      clipId: clip.id,
      mode,
      originX: e.clientX,
      origStart: clip.start,
      origDuration: clip.duration,
    };
    setDragState(st);

    const onMove = (me: MouseEvent) => {
      const dx = me.clientX - st.originX;
      const dt = dx / zoomPxPerSec;
      if (st.mode === "move") {
        let ns = Math.max(0, st.origStart + dt);
        ns = snapValue(ns, st.clipId);
        onMoveOrResizeClip(st.clipId, ns, st.origDuration);
      } else if (st.mode === "trim-right") {
        let nd = Math.max(0.4, st.origDuration + dt);
        const endSnapped = snapValue(st.origStart + nd, st.clipId);
        nd = Math.max(0.4, endSnapped - st.origStart);
        onMoveOrResizeClip(st.clipId, st.origStart, nd);
      } else {
        const clampedDt = Math.min(dt, st.origDuration - 0.4);
        let ns = Math.max(0, st.origStart + clampedDt);
        ns = snapValue(ns, st.clipId);
        const end = st.origStart + st.origDuration;
        const nd = Math.max(0.4, end - ns);
        onMoveOrResizeClip(st.clipId, ns, nd);
      }
    };

    const onUp = () => {
      setDragState(null);
      onCommitClipDrag();
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const startFadeDrag = (
    e: React.MouseEvent,
    clip: TimelineClip,
    side: "in" | "out"
  ) => {
    e.stopPropagation();
    e.preventDefault();
    onSelectClip(clip.id);
    const originX = e.clientX;
    const orig = side === "in" ? clip.fadeIn || 0 : clip.fadeOut || 0;
    const maxFade = Math.min(3, clip.duration * 0.45);

    const onMove = (me: MouseEvent) => {
      const dx = me.clientX - originX;
      const dt = dx / zoomPxPerSec;
      const next = side === "in" ? orig + dt : orig - dt;
      const clamped = Math.max(0, Math.min(maxFade, Math.round(next * 10) / 10));
      onUpdateClipFade(clip.id, side === "in" ? { fadeIn: clamped } : { fadeOut: clamped });
    };

    const onUp = () => {
      onCommitClipDrag();
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const toolBtn =
    "p-1.5 rounded text-[#b6bec8] hover:text-white hover:bg-[#252b34] transition-colors cursor-pointer shrink-0";

  return (
    <section className="flex flex-col bg-[#14171a] border-t border-[#262b33] shrink-0 h-[248px] sm:h-[268px] select-none overflow-hidden">
      {/* Timeline Toolbar */}
      <div className="h-9 px-2.5 bg-[#181b20] border-b border-[#252b33] flex items-center justify-between gap-2 overflow-x-auto nle-scroll shrink-0">
        <div className="flex items-center gap-0.5 shrink-0">
          <button title="Select Tool" className={`${toolBtn} text-[#2dd4bf] bg-[#14b8a6]/12`}>
            <MousePointer2 className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 bg-[#2c333e] mx-1" />
          <button
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className={`${toolBtn} ${!canUndo ? "opacity-35 pointer-events-none" : ""}`}
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            className={`${toolBtn} ${!canRedo ? "opacity-35 pointer-events-none" : ""}`}
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onDelete}
            disabled={!selectedClipId}
            title="Delete selected clip (Del)"
            className={`${toolBtn} ${!selectedClipId ? "opacity-35 pointer-events-none" : "hover:text-rose-400"}`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onSplit}
            title="Split at playhead (S)"
            className={toolBtn}
          >
            <Scissors className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onDuplicate}
            disabled={!selectedClipId}
            title="Duplicate selected clip"
            className={`${toolBtn} ${!selectedClipId ? "opacity-35 pointer-events-none" : ""}`}
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onQuickAddTitle}
            title="Quick add text title"
            className={toolBtn}
          >
            <Type className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onCloseGaps}
            title="Close gaps (Ripple pack clips)"
            className={toolBtn}
          >
            <ArrowLeftToLine className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 bg-[#2c333e] mx-1" />
          <button
            onClick={() => onOpenAIStudio("script")}
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[#2dd4bf] hover:bg-[#14b8a6]/15 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            AI Script
          </button>
          <button
            onClick={onOpenVoiceover}
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[#c4ccd4] hover:text-white hover:bg-[#252b34] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5" />
            Voiceover
          </button>
          <button
            onClick={() => onOpenRecorder("mic")}
            title="Record microphone"
            className={toolBtn}
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onOpenCaptions}
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[#c4ccd4] hover:text-white hover:bg-[#252b34] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Captions className="w-3.5 h-3.5" />
            Captions
          </button>
          {onToggleMixer && (
            <button
              onClick={onToggleMixer}
              title="Toggle multi-track audio mixer & live dB meters"
              className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                mixerOpen
                  ? "bg-[#14b8a6]/20 text-[#2dd4bf] border border-[#14b8a6]/45"
                  : "text-[#c4ccd4] hover:text-white hover:bg-[#252b34] border border-transparent"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Mixer
            </button>
          )}
        </div>

        {/* Right: Snap & Zoom */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={onToggleSnap}
            title="Toggle magnetic snap"
            className={`p-1.5 rounded transition-colors cursor-pointer ${
              snapEnabled ? "text-[#2dd4bf] bg-[#14b8a6]/15" : "text-[#8b949e] hover:bg-[#252b34]"
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
          </button>
          <button onClick={onFitTimeline} title="Fit timeline" className={toolBtn}>
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onZoomChange(Math.max(8, zoomPxPerSec - 6))}
            title="Zoom out"
            className={toolBtn}
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            min={8}
            max={80}
            value={zoomPxPerSec}
            onChange={(e) => onZoomChange(Number(e.target.value))}
            className="nle-slider w-20"
            aria-label="Timeline zoom"
          />
          <button
            onClick={() => onZoomChange(Math.min(80, zoomPxPerSec + 6))}
            title="Zoom in"
            className={toolBtn}
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Track Headers + Scrollable Track Area */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Track Headers */}
        <div className="w-[116px] sm:w-[132px] shrink-0 bg-[#171a1f] border-r border-[#262b33] flex flex-col">
          <div className="h-6 border-b border-[#252b33] px-2 flex items-center justify-between relative">
            <span className="text-[10px] font-medium text-[#75808e]">Tracks</span>
            <button
              onClick={() => setAddTrackOpen((o) => !o)}
              title="Add track"
              className="p-0.5 rounded text-[#9ca6b3] hover:text-[#2dd4bf] hover:bg-[#242a33] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            {addTrackOpen && (
              <div className="absolute right-1 top-6 bg-[#1e2228] border border-[#303742] rounded shadow-xl py-1 z-30 w-28">
                <button
                  onClick={() => { setAddTrackOpen(false); onAddTrack("video"); }}
                  className="w-full px-2.5 py-1 text-[11px] text-left text-[#dce2e8] hover:bg-[#14b8a6]/20 cursor-pointer"
                >
                  + Video Track
                </button>
                <button
                  onClick={() => { setAddTrackOpen(false); onAddTrack("audio"); }}
                  className="w-full px-2.5 py-1 text-[11px] text-left text-[#dce2e8] hover:bg-[#14b8a6]/20 cursor-pointer"
                >
                  + Audio Track
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto nle-scroll">
            {tracks.map((track) => (
              <div
                key={track.id}
                className="h-[54px] border-b border-[#22272f] px-2 flex flex-col justify-center gap-1"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  {track.kind === "video" ? (
                    <Film className="w-3 h-3 text-[#2dd4bf] shrink-0" />
                  ) : track.kind === "title" ? (
                    <Type className="w-3 h-3 text-[#f59e0b] shrink-0" />
                  ) : (
                    <Music className="w-3 h-3 text-[#60a5fa] shrink-0" />
                  )}
                  <span className="text-[11px] font-medium text-[#d8dee6] truncate">
                    {track.name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[#7d8794]">
                  <button
                    onClick={() => onToggleTrackProp(track.id, "locked")}
                    title={track.locked ? "Unlock track" : "Lock track"}
                    className={`hover:text-white cursor-pointer ${track.locked ? "text-[#f59e0b]" : ""}`}
                  >
                    {track.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  </button>
                  {track.kind !== "title" && (
                    <button
                      onClick={() => onToggleTrackProp(track.id, "muted")}
                      title={track.muted ? "Unmute track" : "Mute track"}
                      className={`hover:text-white cursor-pointer ${track.muted ? "text-rose-400" : ""}`}
                    >
                      {track.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                    </button>
                  )}
                  {track.kind === "audio" && (
                    <button
                      onClick={() => onToggleTrackProp(track.id, "solo")}
                      title={track.solo ? "Disable solo" : "Solo track"}
                      className={`px-1 rounded text-[9px] font-bold leading-tight cursor-pointer ${
                        track.solo
                          ? "bg-[#f59e0b] text-[#090c10]"
                          : "hover:text-white text-[#7d8794]"
                      }`}
                    >
                      S
                    </button>
                  )}
                  {track.kind !== "audio" && (
                    <button
                      onClick={() => onToggleTrackProp(track.id, "hidden")}
                      title={track.hidden ? "Show track" : "Hide track"}
                      className={`hover:text-white cursor-pointer ${track.hidden ? "text-rose-400" : ""}`}
                    >
                      {track.hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Scrollable Ruler + Tracks Grid */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-auto nle-scroll relative bg-[#121518]"
          onClick={() => onSelectClip(null)}
        >
          <div style={{ width: `${canvasWidth}px`, minHeight: "100%" }} className="relative">
            {/* Timecode Ruler */}
            <div
              onMouseDown={handleRulerPointer}
              className="h-6 bg-[#171a1f] border-b border-[#252b33] sticky top-0 z-20 cursor-ew-resize"
            >
              {ticks.map((sec) => (
                <div
                  key={sec}
                  style={{ left: `${sec * zoomPxPerSec}px` }}
                  className="absolute top-0 bottom-0 border-l border-[#343b46] pl-1 flex items-center"
                >
                  <span className="font-mono tabular-nums text-[10px] text-[#8b949e] leading-none">
                    {formatRulerTime(sec)}
                  </span>
                </div>
              ))}
            </div>

            {/* Track Lanes */}
            {tracks.map((track) => {
              const trackClips = clips.filter((c) => c.trackId === track.id);
              return (
                <div
                  key={track.id}
                  onDragOver={(e) => {
                    if (e.dataTransfer.types.includes("application/x-cutflow-drag")) {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "copy";
                      setDropTrackId(track.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (dropTrackId === track.id) setDropTrackId(null);
                  }}
                  onDrop={(e) => {
                    const raw = e.dataTransfer.getData("application/x-cutflow-drag");
                    setDropTrackId(null);
                    if (!raw) return;
                    e.preventDefault();
                    e.stopPropagation();
                    try {
                      const payload = JSON.parse(raw) as TimelineDropPayload;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const dropTime = Math.max(0, (e.clientX - rect.left) / zoomPxPerSec);
                      onDropItemToTrack(payload, track.id, dropTime);
                    } catch {
                      // ignore malformed payload
                    }
                  }}
                  className={`h-[54px] border-b border-[#1f242c] relative transition-colors ${
                    track.hidden ? "opacity-45" : ""
                  } ${dropTrackId === track.id ? "bg-[#14b8a6]/12 ring-1 ring-inset ring-[#2dd4bf]/60" : ""}`}
                >
                  {trackClips.length === 0 && (
                    <div className="h-full flex items-center pl-4 text-[11px] text-[#4f5866] pointer-events-none">
                      {track.kind === "video"
                        ? "Drag media, stock scenes, or AI clips here."
                        : track.kind === "audio"
                        ? "Drag AI voiceovers, music, or SFX here."
                        : "Drag titles, captions, or stickers here."}
                    </div>
                  )}

                  {trackClips.map((clip) => {
                    const left = clip.start * zoomPxPerSec;
                    const width = Math.max(24, clip.duration * zoomPxPerSec);
                    const isSelected = selectedClipId === clip.id;
                    const bgClass =
                      clip.kind === "video"
                        ? "bg-[#1a4341] border-[#2c7a74]"
                        : clip.kind === "title"
                        ? "bg-[#4f3d1f] border-[#926c2d]"
                        : "bg-[#1d3954] border-[#326391]";

                    return (
                      <div
                        key={clip.id}
                        style={{ left: `${left}px`, width: `${width}px` }}
                        onMouseDown={(e) => startClipDrag(e, clip, "move")}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectClip(clip.id);
                        }}
                        className={`absolute top-1.5 bottom-1.5 rounded overflow-hidden border transition-shadow cursor-grab active:cursor-grabbing ${bgClass} ${
                          isSelected ? "ring-2 ring-[#2dd4bf] z-10 border-[#2dd4bf]" : "hover:brightness-110"
                        } ${dragState?.clipId === clip.id ? "opacity-90" : ""}`}
                      >
                        {/* Trim left handle */}
                        <div
                          onMouseDown={(e) => startClipDrag(e, clip, "trim-left")}
                          className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-[#2dd4bf]/70 z-20"
                        />
                        {/* Trim right handle */}
                        <div
                          onMouseDown={(e) => startClipDrag(e, clip, "trim-right")}
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-[#2dd4bf]/70 z-20"
                        />

                        {/* Real Video Filmstrip / Image thumbnail background */}
                        {clip.kind === "video" && clip.assetId && (() => {
                          const strip = filmstrips[clip.assetId];
                          const asset = assets.find((a) => a.id === clip.assetId);
                          if (strip && strip.length > 0) {
                            return (
                              <div className="absolute inset-0 flex opacity-38 pointer-events-none z-0">
                                {strip.map((src, i) => (
                                  <img
                                    key={i}
                                    src={src}
                                    alt=""
                                    className="h-full flex-1 object-cover min-w-0"
                                  />
                                ))}
                              </div>
                            );
                          }
                          if (asset?.type === "image" && asset.url) {
                            return (
                              <img
                                src={asset.url}
                                alt=""
                                className="absolute inset-0 w-full h-full object-cover opacity-32 pointer-events-none z-0"
                              />
                            );
                          }
                          return null;
                        })()}

                        {/* Label */}
                        <div className="px-2 pt-0.5 text-[10px] font-medium text-[#f1f5f9] truncate relative z-10 drop-shadow">
                          {clip.titleText || clip.name}
                        </div>

                        {/* Audio Waveform + Fade In/Out handles */}
                        {clip.kind === "audio" && (
                          <>
                            {clip.waveform && (
                              <div className="absolute inset-x-1 bottom-1 h-5 flex items-end gap-[2px] opacity-65 pointer-events-none">
                                {clip.waveform.map((amp, i) => (
                                  <span
                                    key={i}
                                    className="flex-1 bg-[#7dd3fc] rounded-t-xs"
                                    style={{ height: `${Math.round(amp * 100)}%` }}
                                  />
                                ))}
                              </div>
                            )}
                            {(() => {
                              const { hasEq, hasComp } = hasActiveMastering(clip);
                              const tags = [
                                clip.audioMood && clip.autoDuck !== false ? "auto-duck" : "",
                                hasEq ? "EQ" : "",
                                hasComp ? "COMP" : "",
                              ].filter(Boolean);
                              if (tags.length === 0) return null;
                              return (
                                <div className="px-2 text-[9px] text-[#93c5fd]/85 truncate pointer-events-none relative z-10">
                                  {tags.join(" · ")}
                                </div>
                              );
                            })()}
                            {clip.fadeIn > 0 && (
                              <div
                                style={{ width: `${Math.min(width * 0.45, clip.fadeIn * zoomPxPerSec)}px` }}
                                className="absolute left-0 top-0 bottom-0 bg-gradient-to-r from-black/55 to-transparent pointer-events-none"
                              />
                            )}
                            {clip.fadeOut > 0 && (
                              <div
                                style={{ width: `${Math.min(width * 0.45, clip.fadeOut * zoomPxPerSec)}px` }}
                                className="absolute right-0 top-0 bottom-0 bg-gradient-to-l from-black/55 to-transparent pointer-events-none"
                              />
                            )}
                            <div
                              title={`Fade In: ${(clip.fadeIn || 0).toFixed(1)}s (drag)`}
                              onMouseDown={(e) => startFadeDrag(e, clip, "in")}
                              style={{ left: `${Math.max(2, Math.min(width * 0.4, (clip.fadeIn || 0) * zoomPxPerSec))}px` }}
                              className="absolute top-1 w-2 h-2 rounded-full bg-[#e0f2fe] border border-[#0c4a6e] cursor-ew-resize z-20 -translate-x-1/2 opacity-80 hover:opacity-100 hover:scale-125"
                            />
                            <div
                              title={`Fade Out: ${(clip.fadeOut || 0).toFixed(1)}s (drag)`}
                              onMouseDown={(e) => startFadeDrag(e, clip, "out")}
                              style={{ right: `${Math.max(2, Math.min(width * 0.4, (clip.fadeOut || 0) * zoomPxPerSec))}px` }}
                              className="absolute top-1 w-2 h-2 rounded-full bg-[#e0f2fe] border border-[#0c4a6e] cursor-ew-resize z-20 translate-x-1/2 opacity-80 hover:opacity-100 hover:scale-125"
                            />
                          </>
                        )}

                        {/* Video clip subtitle metadata */}
                        {clip.kind === "video" && (
                          <div className="px-2 text-[9px] text-[#9be7df]/90 truncate pointer-events-none relative z-10 drop-shadow">
                            {clip.speedRamp && clip.speedRamp.length > 0 ? "ramp · " : ""}
                            {clip.keyframes && clip.keyframes.length > 0
                              ? `${clip.keyframes.length} kf · `
                              : clip.transitionIn !== "none"
                              ? `${clip.transitionIn} · `
                              : ""}
                            {clip.filter !== "none" ? clip.filter : clip.duration.toFixed(1) + "s"}
                          </div>
                        )}

                        {/* Speed ramp curve sparkline overlay on video clips */}
                        {clip.kind === "video" && clip.speedRamp && clip.speedRamp.length > 0 && (() => {
                          const steps = 20;
                          const minLog = Math.log2(0.25);
                          const maxLog = Math.log2(4.0);
                          const toY = (spd: number) => {
                            const clamped = Math.max(0.25, Math.min(4.0, spd));
                            const norm = (Math.log2(clamped) - minLog) / (maxLog - minLog);
                            return 2 + (1 - norm) * 20;
                          };
                          const coords: Array<[number, number]> = [];
                          for (let i = 0; i <= steps; i++) {
                            const p = i / steps;
                            coords.push([p * 100, toY(sampleSpeedAtProgress(clip, p))]);
                          }
                          const linePath = coords
                            .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
                            .join(" ");
                          const fillPath = `${linePath} L100,24 L0,24 Z`;
                          return (
                            <div className="absolute inset-x-0 bottom-0 h-[24px] w-full pointer-events-none z-0">
                              <svg
                                viewBox="0 0 100 24"
                                preserveAspectRatio="none"
                                className="absolute inset-0 h-full w-full"
                              >
                                <path d={fillPath} fill="#14b8a6" fillOpacity={0.14} />
                                <path
                                  d={linePath}
                                  fill="none"
                                  stroke="#2dd4bf"
                                  strokeOpacity={0.7}
                                  strokeWidth={1.3}
                                  vectorEffect="non-scaling-stroke"
                                />
                              </svg>
                              {clip.speedRamp.map((pt) => {
                                const leftPct = Math.max(0, Math.min(1, pt.progress)) * 100;
                                const topPct = (toY(pt.speed) / 24) * 100;
                                return (
                                  <span
                                    key={pt.id}
                                    style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                                    className="absolute -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[#2dd4bf] border border-[#0c1515]"
                                  />
                                );
                              })}
                            </div>
                          );
                        })()}

                        {/* Keyframe diamond markers along bottom of video clips */}
                        {clip.kind === "video" && clip.keyframes && clip.keyframes.length > 0 && (
                          <div className="absolute inset-x-0 bottom-0.5 h-2.5 pointer-events-none z-10">
                            {clip.keyframes.map((kf) => {
                              const pct = clip.duration > 0 ? Math.max(2, Math.min(98, (kf.time / clip.duration) * 100)) : 0;
                              const isNearPlayhead = Math.abs(currentTime - (clip.start + kf.time)) <= 0.14;
                              return (
                                <button
                                  key={kf.id}
                                  type="button"
                                  title={`Keyframe at ${kf.time.toFixed(2)}s (${Math.round(kf.scale * 100)}%)`}
                                  onMouseDown={(e) => {
                                    e.stopPropagation();
                                  }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectClip(clip.id);
                                    onSeek(clip.start + kf.time);
                                  }}
                                  style={{ left: `${pct}%` }}
                                  className={`pointer-events-auto absolute bottom-0 -translate-x-1/2 w-2 h-2 rotate-45 border border-black/80 transition-transform hover:scale-125 cursor-pointer ${
                                    isNearPlayhead ? "bg-[#2dd4bf]" : "bg-[#f59e0b]"
                                  }`}
                                />
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Interactive transition markers on adjacent video clip cut seams */}
                  {track.kind === "video" &&
                    (() => {
                      const sorted = [...trackClips].sort((a, b) => a.start - b.start);
                      return sorted.slice(1).map((clip, i) => {
                        const prev = sorted[i];
                        const seamDist = Math.abs(prev.start + prev.duration - clip.start);
                        if (seamDist > 0.3) return null;
                        const seamX = clip.start * zoomPxPerSec;
                        const hasTr = clip.transitionIn && clip.transitionIn !== "none";
                        return (
                          <button
                            key={`seam_${prev.id}_${clip.id}`}
                            type="button"
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectClip(clip.id);
                              onSeek(Math.max(0, clip.start + 0.05));
                            }}
                            title={
                              hasTr
                                ? `Transition: ${clip.transitionIn} (${(clip.transitionDuration || 0.55).toFixed(2)}s) — click to edit`
                                : "Hard cut — click to add a transition"
                            }
                            style={{ left: `${seamX}px` }}
                            className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-4 h-4 rounded-sm rotate-45 flex items-center justify-center border transition-transform hover:scale-125 cursor-pointer ${
                              hasTr
                                ? "bg-[#14b8a6] border-[#ccfbf1] text-[#05201e] shadow-md"
                                : "bg-[#1c2128]/90 border-[#4b5563] text-[#94a3b8] hover:border-[#2dd4bf]"
                            }`}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-current" />
                          </button>
                        );
                      });
                    })()}
                </div>
              );
            })}

            {/* Vertical Playhead */}
            <div
              style={{ left: `${currentTime * zoomPxPerSec}px` }}
              className="absolute top-0 bottom-0 w-[1.5px] bg-[#2dd4bf] pointer-events-none z-30"
            >
              <div className="w-2.5 h-3 -ml-[4.5px] bg-[#2dd4bf] rounded-b-sm" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
