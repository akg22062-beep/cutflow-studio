import { useEffect, useRef, useState } from "react";
import { Circle, Mic, MonitorUp, Square, Video, X } from "lucide-react";
import { MediaAsset, formatTimecode, generateFakeWaveform, generateId } from "../types/editor";

interface RecorderModalProps {
  initialMode: "screen" | "webcam" | "mic";
  onClose: () => void;
  onSaveRecording: (asset: MediaAsset) => void;
  onNotify: (msg: string) => void;
}

export function RecorderModal({ initialMode, onClose, onSaveRecording, onNotify }: RecorderModalProps) {
  const [mode, setMode] = useState<"screen" | "webcam" | "mic">(initialMode);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const mediaRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const previewRef = useRef<HTMLVideoElement | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);

  const stopTracks = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    mediaRef.current?.getTracks().forEach((t) => t.stop());
    mediaRef.current = null;
  };

  useEffect(() => {
    return () => stopTracks();
  }, []);

  const handleStart = async () => {
    setError("");
    chunksRef.current = [];
    try {
      let stream: MediaStream;
      if (mode === "screen") {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });
      } else if (mode === "webcam") {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
      } else {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
        });
      }
      mediaRef.current = stream;
      if (previewRef.current && mode !== "mic") {
        previewRef.current.srcObject = stream;
      }

      const mime = mode === "mic" ? "audio/webm" : "video/webm";
      const rec = new MediaRecorder(
        stream,
        MediaRecorder.isTypeSupported(mime) ? { mimeType: mime } : undefined
      );
      recorderRef.current = rec;

      const startMs = Date.now();
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const dur = Math.max(1, (Date.now() - startMs) / 1000);
        const blob = new Blob(chunksRef.current, { type: mime });
        const url = URL.createObjectURL(blob);
        const asset: MediaAsset = {
          id: generateId("rec"),
          name: `${mode}_rec_${new Date().toTimeString().slice(0, 8).replace(/:/g, "-")}.webm`,
          type: mode === "mic" ? "audio" : "video",
          folder: "recordings",
          duration: Math.round(dur * 10) / 10,
          url,
          mimeType: blob.type || mime,
          sizeBytes: blob.size,
          waveform: mode === "mic" ? generateFakeWaveform(Math.floor(dur * 10), 48) : undefined,
          createdAt: Date.now(),
        };
        stopTracks();
        setRecording(false);
        onSaveRecording(asset);
        onNotify("Recording saved to Media Bin & Timeline");
        onClose();
      };

      rec.start(200);
      setRecording(true);
      setElapsed(0);
      timerRef.current = window.setInterval(() => {
        setElapsed((Date.now() - startMs) / 1000);
      }, 200);
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message}. Check browser permissions for ${mode} capture.`
          : "Recording permission denied."
      );
    }
  };

  const handleStop = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#181b20] border border-[#2f3640] rounded-lg shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#262b33] flex items-center justify-between">
          <h2 className="font-display font-semibold text-[14px] text-white">Studio Recorder</h2>
          <button
            onClick={() => {
              stopTracks();
              onClose();
            }}
            className="p-1 text-[#8b949e] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "screen", label: "Screen", icon: MonitorUp },
                { id: "webcam", label: "Webcam", icon: Video },
                { id: "mic", label: "Voice", icon: Mic },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                disabled={recording}
                onClick={() => setMode(id)}
                className={`flex flex-col items-center gap-1 py-2.5 rounded border text-[12px] cursor-pointer transition-colors ${
                  mode === id
                    ? "bg-[#14b8a6]/15 border-[#14b8a6] text-[#2dd4bf]"
                    : "bg-[#13161a] border-[#282e37] text-[#9ca6b3] hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            ))}
          </div>

          {mode !== "mic" && (
            <div className="aspect-video bg-[#0c0e11] rounded border border-[#262b33] overflow-hidden flex items-center justify-center">
              <video ref={previewRef} autoPlay muted className="w-full h-full object-cover" />
            </div>
          )}

          {recording && (
            <div className="text-center font-mono tabular-nums text-[20px] text-rose-400">
              ● {formatTimecode(elapsed, false)}
            </div>
          )}

          {error && (
            <div className="p-2.5 rounded bg-rose-500/10 border border-rose-500/30 text-[12px] text-rose-300">
              {error}
            </div>
          )}

          <div className="flex justify-center">
            {!recording ? (
              <button
                onClick={handleStart}
                className="flex items-center gap-2 px-5 py-2 rounded bg-rose-600 hover:bg-rose-500 text-white text-[13px] font-semibold cursor-pointer"
              >
                <Circle className="w-3.5 h-3.5 fill-current" />
                Start Recording
              </button>
            ) : (
              <button
                onClick={handleStop}
                className="flex items-center gap-2 px-5 py-2 rounded bg-[#232830] hover:bg-[#323a46] border border-[#454f5f] text-white text-[13px] font-semibold cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current text-rose-400" />
                Stop & Save to Project
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
