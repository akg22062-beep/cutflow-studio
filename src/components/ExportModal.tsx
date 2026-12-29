import { useRef, useState } from "react";
import { Download, FileJson, FileText, Loader2, X } from "lucide-react";
import { MediaAsset, ProjectSettings, ProjectState, TimelineClip, formatTimecode, getResolutionDims } from "../types/editor";
import { MediaCache } from "../lib/renderer";
import { exportTimelineToWebM, triggerDownload } from "../lib/videoExporter";
import { generateSrtFromClips } from "../lib/audioAnalysis";
import { buildPortableProjectBlob } from "../lib/projectStore";

interface ExportModalProps {
  project: ProjectState;
  settings: ProjectSettings;
  clips: TimelineClip[];
  tracksHidden: Set<string>;
  tracksMuted: Set<string>;
  masterVolume?: number;
  assets: MediaAsset[];
  mediaCache: MediaCache;
  totalDuration: number;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function ExportModal({
  project,
  settings,
  clips,
  tracksHidden,
  tracksMuted,
  masterVolume = 1,
  assets,
  mediaCache,
  totalDuration,
  onClose,
  onNotify,
}: ExportModalProps) {
  const [filename, setFilename] = useState(settings.name.replace(/[^a-zA-Z0-9_-]+/g, "_") || "cutflow_video");
  const [resOption, setResOption] = useState<"project" | "720p" | "1080p">("720p");
  const [fps, setFps] = useState(30);
  const [includeAudio, setIncludeAudio] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  const dims = (() => {
    const base = getResolutionDims(settings.resolution);
    if (resOption === "project") return base;
    if (resOption === "720p") {
      if (settings.aspectRatio === "9:16") return { width: 720, height: 1280 };
      if (settings.aspectRatio === "1:1") return { width: 720, height: 720 };
      return { width: 1280, height: 720 };
    }
    if (settings.aspectRatio === "9:16") return { width: 1080, height: 1920 };
    if (settings.aspectRatio === "1:1") return { width: 1080, height: 1080 };
    return { width: 1920, height: 1080 };
  })();

  const handleStart = async () => {
    if (totalDuration <= 0.1 || clips.length === 0) {
      setError("Add at least one clip to the timeline before exporting.");
      return;
    }
    setError("");
    setExporting(true);
    setProgress(0);
    setElapsed(0);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const blob = await exportTimelineToWebM({
        width: dims.width,
        height: dims.height,
        fps,
        totalDuration,
        clips,
        tracks: project.tracks,
        tracksHidden,
        tracksMuted,
        masterVolume,
        assets,
        mediaCache,
        includeAudio,
        signal: controller.signal,
        onProgress: (pct, sec) => {
          setProgress(pct);
          setElapsed(sec);
        },
      });
      triggerDownload(blob, `${filename.trim() || "cutflow_video"}.webm`);
      onNotify("Video exported and downloaded!");
      onClose();
    } catch (err) {
      if (err instanceof Error && err.message === "Export cancelled.") {
        onNotify("Export cancelled");
      } else {
        setError(err instanceof Error ? err.message : "Export failed.");
      }
    } finally {
      setExporting(false);
      abortRef.current = null;
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#181b20] border border-[#2f3640] rounded-lg shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#262b33] flex items-center justify-between">
          <h2 className="font-display font-semibold text-[14px] text-white">Export Video</h2>
          <button
            onClick={() => {
              abortRef.current?.abort();
              onClose();
            }}
            className="p-1 text-[#8b949e] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5">
          <label className="block space-y-1">
            <span className="text-[11px] text-[#8b949e]">File Name</span>
            <input
              disabled={exporting}
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              className="w-full bg-[#121518] border border-[#2d343f] rounded px-3 py-1.5 text-[12px] text-white outline-none"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] text-[#8b949e]">Resolution</span>
              <select
                disabled={exporting}
                value={resOption}
                onChange={(e) => setResOption(e.target.value as "project" | "720p" | "1080p")}
                className="w-full bg-[#121518] border border-[#2d343f] rounded px-2.5 py-1.5 text-[12px] text-white outline-none"
              >
                <option value="720p">HD 720p (Fast)</option>
                <option value="1080p">Full HD 1080p</option>
                <option value="project">Match Project</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[#8b949e]">Frame Rate</span>
              <select
                disabled={exporting}
                value={fps}
                onChange={(e) => setFps(Number(e.target.value))}
                className="w-full bg-[#121518] border border-[#2d343f] rounded px-2.5 py-1.5 text-[12px] text-white outline-none"
              >
                <option value={24}>24 fps</option>
                <option value={25}>25 fps</option>
                <option value={30}>30 fps</option>
                <option value={60}>60 fps</option>
              </select>
            </label>
          </div>

          <label className="flex items-center gap-2 text-[12px] text-[#dce2e8] cursor-pointer">
            <input
              type="checkbox"
              checked={includeAudio}
              disabled={exporting}
              onChange={(e) => setIncludeAudio(e.target.checked)}
              className="accent-[#14b8a6]"
            />
            Include audio tracks & synthesized music
          </label>

          <div className="p-2.5 rounded bg-[#121518] border border-[#252b33] flex items-center justify-between text-[11px] text-[#8b949e] font-mono tabular-nums">
            <span>{dims.width}×{dims.height} · WebM</span>
            <span>Duration: {formatTimecode(totalDuration, false)}</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                const srt = generateSrtFromClips(clips);
                if (!srt.trim()) {
                  setError("Add at least one title or caption clip to export SRT.");
                  return;
                }
                const blob = new Blob([srt], { type: "text/plain;charset=utf-8" });
                triggerDownload(blob, `${filename.trim() || "cutflow_subtitles"}.srt`);
                onNotify("Exported SRT subtitles");
              }}
              className="flex items-center justify-center gap-1.5 py-1.5 rounded bg-[#20252d] hover:bg-[#2a313c] border border-[#2f3640] text-[11px] text-[#dce2e8] cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#2dd4bf]" />
              Export .SRT
            </button>
            <button
              type="button"
              onClick={() => {
                const blob = buildPortableProjectBlob(project);
                triggerDownload(blob, `${filename.trim() || "cutflow_project"}.cutflow.json`);
                onNotify("Exported portable project file");
              }}
              className="flex items-center justify-center gap-1.5 py-1.5 rounded bg-[#20252d] hover:bg-[#2a313c] border border-[#2f3640] text-[11px] text-[#dce2e8] cursor-pointer"
            >
              <FileJson className="w-3.5 h-3.5 text-[#f59e0b]" />
              Export Project
            </button>
          </div>

          {exporting && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#2dd4bf]">Rendering timeline video...</span>
                <span className="font-mono tabular-nums text-white">
                  {progress}% ({formatTimecode(elapsed, false)})
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#242a33] overflow-hidden">
                <div className="h-full bg-[#14b8a6] transition-all duration-150" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          {error && (
            <div className="p-2 rounded bg-rose-500/10 border border-rose-500/30 text-[12px] text-rose-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              onClick={() => {
                if (exporting) abortRef.current?.abort();
                else onClose();
              }}
              className="px-4 py-1.5 rounded bg-[#232830] hover:bg-[#2d343f] text-[12px] text-[#dce2e8] cursor-pointer"
            >
              {exporting ? "Cancel Export" : "Close"}
            </button>
            <button
              onClick={handleStart}
              disabled={exporting}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded bg-[#14b8a6] hover:bg-[#0d9488] disabled:opacity-60 text-[#091211] text-[12px] font-semibold cursor-pointer"
            >
              {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              {exporting ? "Exporting..." : "Start Export"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
