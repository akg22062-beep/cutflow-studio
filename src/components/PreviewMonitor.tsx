import { useEffect, useRef, useState } from "react";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Move,
  Pause,
  Play,
  SkipBack,
  SlidersHorizontal,
  Smartphone,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  AspectRatio,
  MediaAsset,
  ProjectSettings,
  SceneThemeId,
  TimelineClip,
  formatTimecode,
} from "../types/editor";
import {
  MediaCache,
  drawProceduralScene,
  integrateSpeedTime,
  renderCompositeFrame,
  sampleSpeedAtProgress,
} from "../lib/renderer";
import { triggerDownload } from "../lib/videoExporter";

interface PreviewMonitorProps {
  mode: "timeline" | "source";
  onModeChange: (m: "timeline" | "source") => void;
  settings: ProjectSettings;
  clips: TimelineClip[];
  tracksHidden: Set<string>;
  assets: MediaAsset[];
  mediaCache: MediaCache;
  currentTime: number;
  totalDuration: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onStop: () => void;
  onSeek: (t: number) => void;
  onChangeAspectRatio: (ratio: AspectRatio) => void;
  masterMuted: boolean;
  onToggleMute: () => void;
  sourceAsset: MediaAsset | null;
  sourceScene: { theme: SceneThemeId; name: string; duration: number } | null;
  selectedClip: TimelineClip | null;
  onUpdateClip: (id: string, patch: Partial<TimelineClip>, commit?: boolean) => void;
  onReframeVertical: () => void;
  onOpenInspectorDrawer: () => void;
  onNotify: (msg: string) => void;
}

export function PreviewMonitor({
  mode,
  onModeChange,
  settings,
  clips,
  tracksHidden,
  assets,
  mediaCache,
  currentTime,
  totalDuration,
  isPlaying,
  onTogglePlay,
  onStop,
  onSeek,
  onChangeAspectRatio,
  masterMuted,
  onToggleMute,
  sourceAsset,
  sourceScene,
  selectedClip,
  onUpdateClip,
  onReframeVertical,
  onOpenInspectorDrawer,
  onNotify,
}: PreviewMonitorProps) {
  const [quality, setQuality] = useState<"full" | "half" | "quarter">("full");
  const [dragGuides, setDragGuides] = useState<{ x: boolean; y: boolean; label: string } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canDirectDrag = Boolean(
    mode === "timeline" &&
      selectedClip &&
      (selectedClip.kind === "title" || selectedClip.kind === "video") &&
      currentTime >= selectedClip.start &&
      currentTime <= selectedClip.start + selectedClip.duration
  );

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDirectDrag || !selectedClip) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;

    const origPosX = selectedClip.posX ?? (selectedClip.stickerId ? 82 : selectedClip.textAlign === "left" ? 8 : selectedClip.textAlign === "right" ? 92 : 50);
    const origPosY = selectedClip.posY ?? (selectedClip.stickerId ? 22 : 50);
    const origOffX = selectedClip.offsetX ?? 0;
    const origOffY = selectedClip.offsetY ?? 0;

    const onMove = (me: PointerEvent) => {
      const dxPct = ((me.clientX - startX) / Math.max(1, rect.width)) * 100;
      const dyPct = ((me.clientY - startY) / Math.max(1, rect.height)) * 100;
      if (selectedClip.kind === "title") {
        let nx = Math.max(6, Math.min(94, origPosX + dxPct));
        let ny = Math.max(8, Math.min(94, origPosY + dyPct));
        const snapX = Math.abs(nx - 50) < 2.2;
        const snapY = Math.abs(ny - 50) < 2.2;
        if (snapX) nx = 50;
        if (snapY) ny = 50;
        setDragGuides({ x: snapX, y: snapY, label: `${Math.round(nx)}%, ${Math.round(ny)}%` });
        onUpdateClip(selectedClip.id, { posX: Math.round(nx * 10) / 10, posY: Math.round(ny * 10) / 10 }, false);
      } else {
        let nx = Math.max(-100, Math.min(100, origOffX + dxPct));
        let ny = Math.max(-100, Math.min(100, origOffY + dyPct));
        const snapX = Math.abs(nx) < 2.2;
        const snapY = Math.abs(ny) < 2.2;
        if (snapX) nx = 0;
        if (snapY) ny = 0;
        setDragGuides({ x: snapX, y: snapY, label: `X ${Math.round(nx)}% · Y ${Math.round(ny)}%` });
        onUpdateClip(selectedClip.id, { offsetX: Math.round(nx * 10) / 10, offsetY: Math.round(ny * 10) / 10 }, false);
      }
    };

    const onUp = () => {
      setDragGuides(null);
      onUpdateClip(selectedClip.id, {}, true);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const scaleFactor = quality === "full" ? 1 : quality === "half" ? 0.65 : 0.4;

  const baseDims =
    settings.aspectRatio === "9:16"
      ? { w: 540, h: 960 }
      : settings.aspectRatio === "1:1"
      ? { w: 720, h: 720 }
      : settings.aspectRatio === "4:5"
      ? { w: 640, h: 800 }
      : { w: 960, h: 540 };

  const cw = Math.max(200, Math.round(baseDims.w * scaleFactor));
  const ch = Math.max(200, Math.round(baseDims.h * scaleFactor));

  // Sync HTML5 video elements in cache when seeking / playing
  useEffect(() => {
    const activeVideoClips = clips.filter(
      (c) => c.kind === "video" && c.assetId && currentTime >= c.start && currentTime <= c.start + c.duration
    );
    const activeIds = new Set(activeVideoClips.map((c) => c.assetId!));

    mediaCache.videos.forEach((vid, id) => {
      if (!activeIds.has(id) && !vid.paused) {
        vid.pause();
      }
    });

    for (const clip of activeVideoClips) {
      const vid = mediaCache.videos.get(clip.assetId!);
      if (!vid) continue;
      const clipElapsed = Math.max(0, currentTime - clip.start);
      const clipProgress = clip.duration > 0 ? Math.max(0, Math.min(1, clipElapsed / clip.duration)) : 0;
      const target = Math.max(0, integrateSpeedTime(clip, clipElapsed) + (clip.trimStart || 0));
      vid.muted = masterMuted || clip.muted;
      vid.volume = Math.max(0, Math.min(1, clip.volume ?? 1));
      vid.playbackRate = sampleSpeedAtProgress(clip, clipProgress);

      if (Math.abs(vid.currentTime - target) > 0.25) {
        try {
          vid.currentTime = target;
        } catch {
          // ignore seeking error prior to metadata
        }
      }
      if (isPlaying && vid.paused) {
        vid.play().catch(() => {});
      } else if (!isPlaying && !vid.paused) {
        vid.pause();
      }
    }
  }, [currentTime, isPlaying, clips, mediaCache, masterMuted]);

  // Draw active preview frame
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (mode === "timeline") {
      renderCompositeFrame(ctx, cw, ch, currentTime, clips, tracksHidden, assets, mediaCache);
      return;
    }

    // Source preview mode
    let raf = 0;
    const startMs = performance.now();

    const drawSource = (now: number) => {
      const elapsed = (now - startMs) / 1000;
      ctx.clearRect(0, 0, cw, ch);
      ctx.fillStyle = "#090b0d";
      ctx.fillRect(0, 0, cw, ch);

      if (sourceScene) {
        drawProceduralScene(ctx, sourceScene.theme, cw, ch, elapsed);
        raf = requestAnimationFrame(drawSource);
      } else if (sourceAsset?.type === "scene") {
        drawProceduralScene(ctx, sourceAsset.sceneTheme || "castle-trails", cw, ch, elapsed);
        raf = requestAnimationFrame(drawSource);
      } else if (sourceAsset?.type === "image" && sourceAsset.url) {
        const img = mediaCache.images.get(sourceAsset.id);
        if (img && img.complete && img.naturalWidth > 0) {
          const r = Math.min(cw / img.naturalWidth, ch / img.naturalHeight);
          const iw = img.naturalWidth * r;
          const ih = img.naturalHeight * r;
          ctx.drawImage(img, (cw - iw) / 2, (ch - ih) / 2, iw, ih);
        }
      } else if (sourceAsset?.type === "video" && sourceAsset.url) {
        const vid = mediaCache.videos.get(sourceAsset.id);
        if (vid && vid.readyState >= 2) {
          const r = Math.min(cw / vid.videoWidth, ch / vid.videoHeight);
          const vw = vid.videoWidth * r;
          const vh = vid.videoHeight * r;
          ctx.drawImage(vid, (cw - vw) / 2, (ch - vh) / 2, vw, vh);
        } else {
          drawProceduralScene(ctx, "editorial-studio", cw, ch, 1);
        }
      } else {
        drawProceduralScene(ctx, "castle-trails", cw, ch, 1.5);
      }
    };

    drawSource(startMs);
    return () => {
      if (raf) cancelAnimationFrame(raf);
    };
  }, [mode, cw, ch, currentTime, clips, tracksHidden, assets, mediaCache, sourceAsset, sourceScene]);

  const handleSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (blob) {
        triggerDownload(blob, `${settings.name || "frame"}_${formatTimecode(currentTime).replace(/:/g, "-")}.png`);
        onNotify("Snapshot saved as PNG");
      }
    }, "image/png");
  };

  const handleFullscreen = () => {
    if (stageRef.current?.requestFullscreen) {
      stageRef.current.requestFullscreen().catch(() => {});
    }
  };

  const safeDur = Math.max(1, totalDuration);

  return (
    <section className="flex flex-col h-full bg-[#131619] border-r border-[#262b33] min-w-0 overflow-hidden">
      {/* Header tabs: Timeline / Source + Quality */}
      <div className="h-9 px-3 border-b border-[#232830] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-4">
          <button
            onClick={() => onModeChange("timeline")}
            className={`text-[12px] font-medium h-9 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              mode === "timeline"
                ? "text-[#2dd4bf] border-[#14b8a6]"
                : "text-[#8b949e] border-transparent hover:text-[#e6eaee]"
            }`}
          >
            Timeline
          </button>
          <button
            onClick={() => onModeChange("source")}
            className={`text-[12px] font-medium h-9 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              mode === "source"
                ? "text-[#2dd4bf] border-[#14b8a6]"
                : "text-[#8b949e] border-transparent hover:text-[#e6eaee]"
            }`}
          >
            Source
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onReframeVertical}
            title="Reframe timeline to 9:16 vertical Reels/Shorts"
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#1e2228] hover:bg-[#14b8a6]/20 border border-[#2c333e] hover:border-[#14b8a6]/50 text-[11px] text-[#cbd5e1] hover:text-[#2dd4bf] cursor-pointer whitespace-nowrap"
          >
            <Smartphone className="w-3 h-3" />
            <span className="hidden sm:inline">9:16</span>
          </button>
          <select
            value={quality}
            onChange={(e) => setQuality(e.target.value as "full" | "half" | "quarter")}
            aria-label="Preview quality"
            className="bg-[#1e2228] border border-[#2c333e] rounded px-2 py-0.5 text-[11px] text-[#cbd5e1] outline-none cursor-pointer"
          >
            <option value="full">Full</option>
            <option value="half">Half</option>
            <option value="quarter">Quarter</option>
          </select>
          <button
            type="button"
            onClick={onOpenInspectorDrawer}
            title="Open Inspector"
            className="lg:hidden flex items-center gap-1 px-2 py-0.5 rounded bg-[#1e2228] hover:bg-[#2a313c] border border-[#2c333e] text-[11px] text-[#2dd4bf] cursor-pointer"
          >
            <SlidersHorizontal className="w-3 h-3" />
            Edit
          </button>
        </div>
      </div>

      {/* Canvas stage */}
      <div
        ref={stageRef}
        className="flex-1 flex items-center justify-center p-3 bg-[#0e1013] min-h-0 overflow-hidden relative"
      >
        <div className="relative max-w-full max-h-full flex items-center justify-center shadow-2xl border border-[#22272f] bg-black rounded-sm overflow-hidden">
          <canvas
            ref={canvasRef}
            width={cw}
            height={ch}
            onPointerDown={handleCanvasPointerDown}
            className={`block max-w-full max-h-full object-contain touch-none ${
              canDirectDrag ? "cursor-move" : ""
            }`}
            style={{
              aspectRatio:
                settings.aspectRatio === "9:16"
                  ? "9 / 16"
                  : settings.aspectRatio === "1:1"
                  ? "1 / 1"
                  : settings.aspectRatio === "4:5"
                  ? "4 / 5"
                  : "16 / 9",
              maxHeight: "calc(100vh - 390px)",
              minHeight: "140px",
            }}
          />
          {dragGuides?.x && (
            <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px bg-[#2dd4bf] pointer-events-none" />
          )}
          {dragGuides?.y && (
            <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-px bg-[#2dd4bf] pointer-events-none" />
          )}
          {dragGuides && (
            <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono tabular-nums text-[#2dd4bf] pointer-events-none">
              {dragGuides.label}
            </div>
          )}
          {canDirectDrag && !dragGuides && (
            <div className="absolute top-2 right-2 flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/65 text-[10px] text-[#cbd5e1] pointer-events-none">
              <Move className="w-2.5 h-2.5 text-[#2dd4bf]" />
              Drag to move
            </div>
          )}
          {mode === "source" && (sourceScene || sourceAsset) && (
            <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 text-[11px] text-[#e6eaee] truncate max-w-[70%]">
              {sourceScene ? sourceScene.name : sourceAsset?.name}
            </div>
          )}
        </div>
      </div>

      {/* Scrubber bar */}
      <div className="px-3 pt-2 pb-1 flex items-center gap-3 shrink-0 bg-[#15181c] border-t border-[#22272f]">
        <input
          type="range"
          min={0}
          max={safeDur}
          step={0.04}
          value={Math.min(safeDur, currentTime)}
          onChange={(e) => onSeek(Number(e.target.value))}
          className="nle-slider flex-1"
          aria-label="Timeline scrubber"
        />
        <span className="font-mono tabular-nums text-[11px] text-[#2dd4bf] whitespace-nowrap shrink-0">
          {formatTimecode(currentTime, true, settings.fps)}
          <span className="text-[#6b7582]"> / {formatTimecode(totalDuration, true, settings.fps)}</span>
        </span>
      </div>

      {/* Transport Controls */}
      <div className="px-3 py-2 flex items-center justify-between gap-2 bg-[#15181c] shrink-0">
        <div className="flex items-center gap-1">
          <button
            onClick={() => onSeek(0)}
            title="Jump to start"
            className="p-1.5 rounded text-[#a9b2bd] hover:text-white hover:bg-[#22272f] cursor-pointer"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onSeek(Math.max(0, currentTime - 1 / settings.fps))}
            title="Previous frame"
            className="p-1.5 rounded text-[#a9b2bd] hover:text-white hover:bg-[#22272f] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={onTogglePlay}
            title="Play / Pause (Space)"
            className="w-7 h-7 rounded bg-[#14b8a6] hover:bg-[#0d9488] text-[#091211] flex items-center justify-center cursor-pointer transition-colors"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>
          <button
            onClick={onStop}
            title="Stop"
            className="p-1.5 rounded text-[#a9b2bd] hover:text-white hover:bg-[#22272f] cursor-pointer"
          >
            <Square className="w-3 h-3" />
          </button>
          <button
            onClick={() => onSeek(Math.min(safeDur, currentTime + 1 / settings.fps))}
            title="Next frame"
            className="p-1.5 rounded text-[#a9b2bd] hover:text-white hover:bg-[#22272f] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <select
            value={settings.aspectRatio}
            onChange={(e) => onChangeAspectRatio(e.target.value as AspectRatio)}
            title="Project aspect ratio"
            className="bg-[#1e2228] border border-[#2c333e] rounded px-1.5 py-0.5 text-[11px] font-mono text-[#cbd5e1] outline-none cursor-pointer"
          >
            <option value="16:9">16:9</option>
            <option value="9:16">9:16</option>
            <option value="1:1">1:1</option>
            <option value="4:5">4:5</option>
          </select>

          <button
            onClick={handleSnapshot}
            title="Capture snapshot PNG"
            className="p-1.5 rounded text-[#a9b2bd] hover:text-white hover:bg-[#22272f] cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={onToggleMute}
            title={masterMuted ? "Unmute" : "Mute"}
            className="p-1.5 rounded text-[#a9b2bd] hover:text-white hover:bg-[#22272f] cursor-pointer"
          >
            {masterMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={handleFullscreen}
            title="Fullscreen preview"
            className="p-1.5 rounded text-[#a9b2bd] hover:text-white hover:bg-[#22272f] cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
}
