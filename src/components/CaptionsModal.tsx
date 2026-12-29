import { useState } from "react";
import { Captions, Download, FileText, Loader2, Upload, X } from "lucide-react";
import { TimelineClip } from "../types/editor";
import { ParsedSrtCue, generateSrtFromClips, parseSrtText } from "../lib/audioAnalysis";
import { triggerDownload } from "../lib/videoExporter";

interface CaptionsModalProps {
  clips: TimelineClip[];
  onClose: () => void;
  onAddCaptionLines: (lines: string[], style: "subtitle" | "karaoke") => void;
  onAddSrtCues: (cues: ParsedSrtCue[], style: "subtitle" | "karaoke") => void;
  onNotify: (msg: string) => void;
}

export function CaptionsModal({
  clips,
  onClose,
  onAddCaptionLines,
  onAddSrtCues,
  onNotify,
}: CaptionsModalProps) {
  const [text, setText] = useState("");
  const [captionStyle, setCaptionStyle] = useState<"subtitle" | "karaoke">("karaoke");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleFileTranscribe = async (file: File) => {
    setError("");
    setLoading(true);
    try {
      const ab = await file.arrayBuffer();
      const bytes = new Uint8Array(ab);
      let binary = "";
      for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
      const base64 = btoa(binary);

      const resp = await fetch("/api/ai/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: file.type || "audio/wav",
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Transcription failed.");
      setText(data.transcript || "");
      onNotify("Audio transcribed successfully!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not transcribe audio file.");
    } finally {
      setLoading(false);
    }
  };

  const handleImportSrt = async (file: File) => {
    setError("");
    try {
      const raw = await file.text();
      const cues = parseSrtText(raw);
      if (cues.length === 0) {
        setError("No valid subtitle timestamps found in that SRT file.");
        return;
      }
      onAddSrtCues(cues, captionStyle);
      onNotify(`Imported ${cues.length} SRT subtitle cue${cues.length === 1 ? "" : "s"}`);
      onClose();
    } catch {
      setError("Could not read SRT file.");
    }
  };

  const handleExportSrt = () => {
    const srt = generateSrtFromClips(clips);
    if (!srt.trim()) {
      setError("No title or caption clips on the timeline to export.");
      return;
    }
    triggerDownload(new Blob([srt], { type: "text/plain;charset=utf-8" }), "cutflow_subtitles.srt");
    onNotify("Exported timeline subtitles as .SRT");
  };

  const handleApply = () => {
    const raw = text.trim();
    if (!raw) {
      setError("Transcribe an audio file or paste text lines first.");
      return;
    }
    const parts = raw
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    onAddCaptionLines(parts, captionStyle);
    onNotify(`Added ${parts.length} ${captionStyle} caption clip${parts.length === 1 ? "" : "s"}`);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#181b20] border border-[#2f3640] rounded-lg shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#262b33] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Captions className="w-4 h-4 text-[#2dd4bf]" />
            <h2 className="font-display font-semibold text-[14px] text-white">Captions & SRT</h2>
          </div>
          <button onClick={onClose} className="p-1 text-[#8b949e] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5">
          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-md border border-dashed border-[#343c49] hover:border-[#14b8a6] bg-[#121518] text-[11px] text-[#c4ccd4] hover:text-[#2dd4bf] cursor-pointer transition-colors">
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileTranscribe(f);
                  e.target.value = "";
                }}
              />
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              {loading ? "Transcribing..." : "Transcribe Audio"}
            </label>

            <label className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-md border border-dashed border-[#343c49] hover:border-[#14b8a6] bg-[#121518] text-[11px] text-[#c4ccd4] hover:text-[#2dd4bf] cursor-pointer transition-colors">
              <input
                type="file"
                accept=".srt,text/plain"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportSrt(f);
                  e.target.value = "";
                }}
              />
              <FileText className="w-3.5 h-3.5" />
              Import .SRT
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setCaptionStyle("karaoke")}
              className={`py-1.5 px-2 rounded border text-[11px] font-medium cursor-pointer ${
                captionStyle === "karaoke"
                  ? "bg-[#14b8a6]/15 border-[#14b8a6] text-[#2dd4bf]"
                  : "bg-[#121518] border-[#2d343f] text-[#b6bec8]"
              }`}
            >
              Karaoke Word Highlight
            </button>
            <button
              type="button"
              onClick={() => setCaptionStyle("subtitle")}
              className={`py-1.5 px-2 rounded border text-[11px] font-medium cursor-pointer ${
                captionStyle === "subtitle"
                  ? "bg-[#14b8a6]/15 border-[#14b8a6] text-[#2dd4bf]"
                  : "bg-[#121518] border-[#2d343f] text-[#b6bec8]"
              }`}
            >
              Classic Subtitle Bar
            </button>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] text-[#8b949e]">Or paste script lines to split into captions</span>
            <textarea
              rows={4}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Line one appears first.&#10;Line two appears next on the timeline."
              className="w-full bg-[#121518] border border-[#2d343f] focus:border-[#14b8a6] rounded px-3 py-2 text-[12px] text-white outline-none resize-none"
            />
          </label>

          {error && (
            <div className="p-2 rounded bg-rose-500/10 border border-rose-500/30 text-[12px] text-rose-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleExportSrt}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#232830] hover:bg-[#2d343f] text-[11px] text-[#2dd4bf] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export .SRT
            </button>
            <div className="flex gap-2">
              <button onClick={onClose} className="px-3.5 py-1.5 rounded bg-[#232830] text-[12px] text-[#dce2e8] cursor-pointer">
                Cancel
              </button>
              <button
                onClick={handleApply}
                className="px-4 py-1.5 rounded bg-[#14b8a6] hover:bg-[#0d9488] text-[#091211] text-[12px] font-semibold cursor-pointer"
              >
                Add Captions
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
