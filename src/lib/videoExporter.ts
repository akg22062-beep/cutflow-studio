import {
  CameraMotion,
  EffectId,
  FilterId,
  MediaAsset,
  MusicMood,
  SceneThemeId,
  TimelineClip,
  Track,
} from "../types/editor";
import {
  MediaCache,
  applyCameraMotion,
  drawPostEffects,
  drawProceduralScene,
  drawTitleOverlay,
  renderCompositeFrame,
} from "./renderer";
import { synthesizeMoodWavBuffer } from "./audioSynth";
import { getVoiceoverDuckWindows } from "./audioAnalysis";
import { buildMasteringChain } from "./audioMastering";

function pickMimeType(): string {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(c)) {
      return c;
    }
  }
  return "video/webm";
}

export interface TextToVideoOptions {
  prompt: string;
  headline?: string;
  subtitle?: string;
  sceneTheme: SceneThemeId;
  cameraMotion: CameraMotion;
  filter: FilterId;
  effect: EffectId;
  musicMood?: MusicMood;
  width: number;
  height: number;
  duration: number;
  fps?: number;
  onProgress?: (pct: number) => void;
}

/**
 * Generates a REAL playable, downloadable WebM video clip directly in the browser
 * using HTML5 Canvas + Web Audio + MediaRecorder — unlimited & 100% free.
 */
export async function renderTextToVideoBlob(opts: TextToVideoOptions): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = opts.width;
  canvas.height = opts.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not initialize 2D video canvas.");

  const fps = opts.fps || 30;
  const canvasStream = canvas.captureStream(fps);

  let audioCtx: AudioContext | null = null;
  let audioSource: AudioBufferSourceNode | null = null;

  try {
    if (opts.musicMood) {
      audioCtx = new AudioContext();
      const dest = audioCtx.createMediaStreamDestination();
      const buf = synthesizeMoodWavBuffer(audioCtx, opts.musicMood, opts.duration);
      audioSource = audioCtx.createBufferSource();
      audioSource.buffer = buf;
      const gain = audioCtx.createGain();
      gain.gain.value = 0.45;
      audioSource.connect(gain);
      gain.connect(dest);
      dest.stream.getAudioTracks().forEach((t) => canvasStream.addTrack(t));
      audioSource.start(0);
    }
  } catch {
    // Continue silent if Web Audio blocked
  }

  const mimeType = pickMimeType();
  const recorder = new MediaRecorder(canvasStream, {
    mimeType,
    videoBitsPerSecond: opts.width >= 1920 ? 5_500_000 : 3_200_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const titleClip: TimelineClip | null = opts.headline
    ? {
        id: "t_gen",
        trackId: "trk_title_1",
        kind: "title",
        name: "Title",
        start: 0,
        duration: opts.duration,
        trimStart: 0,
        speed: 1,
        volume: 1,
        muted: false,
        fadeIn: 0.45,
        fadeOut: 0.55,
        opacity: 1,
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
        filter: "none",
        brightness: 100,
        contrast: 100,
        saturation: 100,
        effect: "none",
        transitionIn: "fade",
        transitionDuration: 0.4,
        titleText: opts.headline,
        subtitleText: opts.subtitle || opts.prompt.slice(0, 80),
        titleStyle: "bold-opener",
        titleColor: "#f8fafc",
        titleBg: "rgba(17,19,22,0.42)",
        fontSize: Math.round(opts.width > opts.height ? 58 : 52),
        textAlign: "center",
        posY: 50,
        titleAnimation: "slide-up",
      }
    : null;

  return new Promise<Blob>((resolve, reject) => {
    recorder.onerror = () => reject(new Error("Video recording failed."));
    recorder.onstop = () => {
      try {
        audioSource?.stop();
        audioCtx?.close();
      } catch {
        // ignore cleanup error
      }
      resolve(new Blob(chunks, { type: mimeType }));
    };

    recorder.start(100);
    const startMs = performance.now();
    const totalMs = opts.duration * 1000;

    const tick = () => {
      const elapsedMs = performance.now() - startMs;
      const t = Math.min(opts.duration, elapsedMs / 1000);
      const progress = t / opts.duration;

      ctx.save();
      ctx.clearRect(0, 0, opts.width, opts.height);
      applyCameraMotion(ctx, opts.cameraMotion, progress, opts.width, opts.height);
      drawProceduralScene(ctx, opts.sceneTheme, opts.width, opts.height, t);
      ctx.restore();
      drawPostEffects(ctx, opts.effect, opts.filter, opts.width, opts.height, t);
      if (titleClip) {
        drawTitleOverlay(ctx, titleClip, t, opts.width, opts.height);
      }

      // Subtle bottom progress bar
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.fillRect(0, opts.height - 4, opts.width, 4);
      ctx.fillStyle = "#14b8a6";
      ctx.fillRect(0, opts.height - 4, opts.width * progress, 4);

      opts.onProgress?.(Math.min(99, Math.round(progress * 100)));

      if (elapsedMs < totalMs) {
        requestAnimationFrame(tick);
      } else {
        opts.onProgress?.(100);
        setTimeout(() => recorder.stop(), 80);
      }
    };

    requestAnimationFrame(tick);
  });
}

export interface TimelineExportOptions {
  width: number;
  height: number;
  fps: number;
  totalDuration: number;
  clips: TimelineClip[];
  tracks?: Track[];
  tracksHidden: Set<string>;
  tracksMuted: Set<string>;
  masterVolume?: number;
  assets: MediaAsset[];
  mediaCache: MediaCache;
  includeAudio: boolean;
  onProgress?: (pct: number, elapsed: number) => void;
  signal?: AbortSignal;
}

/**
 * Exports the entire multi-track timeline (scenes, uploaded videos/images, transitions,
 * filters, effects, titles, stickers, and synthesized audio/voiceovers) to a real .webm video file.
 */
export async function exportTimelineToWebM(opts: TimelineExportOptions): Promise<Blob> {
  const duration = Math.max(1, opts.totalDuration);
  const canvas = document.createElement("canvas");
  canvas.width = opts.width;
  canvas.height = opts.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable for export.");

  const stream = canvas.captureStream(opts.fps);
  let audioCtx: AudioContext | null = null;
  const activeNodes: AudioBufferSourceNode[] = [];

  if (opts.includeAudio) {
    try {
      audioCtx = new AudioContext();
      const dest = audioCtx.createMediaStreamDestination();
      const audioClips = opts.clips.filter(
        (c) => c.kind === "audio" && !c.muted && !opts.tracksMuted.has(c.trackId)
      );
      const assetMap = new Map(opts.assets.map((a) => [a.id, a]));

      const masterGain = audioCtx.createGain();
      masterGain.gain.value = Math.max(0, Math.min(1.5, opts.masterVolume ?? 1));
      masterGain.connect(dest);

      const trackMap = new Map((opts.tracks || []).map((t) => [t.id, t]));
      const trackBuses = new Map<string, GainNode>();
      const getTrackBus = (trackId: string): AudioNode => {
        const existing = trackBuses.get(trackId);
        if (existing) return existing;
        const tr = trackMap.get(trackId);
        const tGain = audioCtx!.createGain();
        tGain.gain.value = Math.max(0, Math.min(1.5, tr?.volume ?? 1));
        if (typeof audioCtx!.createStereoPanner === "function") {
          const panner = audioCtx!.createStereoPanner();
          panner.pan.value = Math.max(-1, Math.min(1, tr?.pan ?? 0));
          tGain.connect(panner);
          panner.connect(masterGain);
        } else {
          tGain.connect(masterGain);
        }
        trackBuses.set(trackId, tGain);
        return tGain;
      };

      const duckWindows = getVoiceoverDuckWindows(opts.clips, opts.tracksMuted);

      for (const aClip of audioClips) {
        const startAt = audioCtx.currentTime + Math.max(0, aClip.start);
        const endAt = startAt + Math.max(0.1, aClip.duration);
        const baseVol = Math.max(0, Math.min(1, aClip.volume ?? 0.8));
        const gainNode = audioCtx.createGain();
        gainNode.gain.setValueAtTime(aClip.fadeIn > 0 ? 0.001 : baseVol, startAt);
        if (aClip.fadeIn > 0) {
          gainNode.gain.linearRampToValueAtTime(baseVol, startAt + Math.min(aClip.fadeIn, aClip.duration * 0.45));
        }
        if (aClip.fadeOut > 0) {
          gainNode.gain.setValueAtTime(baseVol, Math.max(startAt, endAt - Math.min(aClip.fadeOut, aClip.duration * 0.45)));
          gainNode.gain.linearRampToValueAtTime(0.001, endAt);
        }
        if (aClip.audioMood && aClip.autoDuck !== false && duckWindows.length > 0) {
          for (const dw of duckWindows) {
            if (dw.end < aClip.start || dw.start > aClip.start + aClip.duration) continue;
            const dStart = audioCtx.currentTime + Math.max(aClip.start, dw.start);
            const dEnd = audioCtx.currentTime + Math.min(aClip.start + aClip.duration, dw.end);
            gainNode.gain.linearRampToValueAtTime(baseVol * 0.25, Math.max(startAt, dStart));
            gainNode.gain.setValueAtTime(baseVol * 0.25, Math.max(startAt, dEnd));
            gainNode.gain.linearRampToValueAtTime(baseVol, Math.min(endAt, dEnd + 0.28));
          }
        }
        gainNode.connect(getTrackBus(aClip.trackId));
        const masterChain = buildMasteringChain(audioCtx, aClip);
        const destInput: AudioNode = masterChain ? masterChain.input : gainNode;
        if (masterChain) {
          masterChain.output.connect(gainNode);
        }

        if (aClip.audioMood) {
          const buf = synthesizeMoodWavBuffer(audioCtx, aClip.audioMood, aClip.duration);
          const src = audioCtx.createBufferSource();
          src.buffer = buf;
          src.connect(destInput);
          src.start(startAt, 0, aClip.duration);
          activeNodes.push(src);
        } else if (aClip.assetId) {
          const asset = assetMap.get(aClip.assetId);
          if (asset?.url) {
            try {
              const resp = await fetch(asset.url);
              const ab = await resp.arrayBuffer();
              const decoded = await audioCtx.decodeAudioData(ab);
              const src = audioCtx.createBufferSource();
              src.buffer = decoded;
              src.connect(destInput);
              src.start(startAt, aClip.trimStart || 0, Math.min(decoded.duration, aClip.duration));
              activeNodes.push(src);
            } catch {
              // Skip un-decodable clip cleanly
            }
          }
        }
      }

      dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    } catch {
      // Proceed silently if audio context fails
    }
  }

  const mimeType = pickMimeType();
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: opts.width >= 1920 ? 6_000_000 : 3_500_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  return new Promise<Blob>((resolve, reject) => {
    recorder.onerror = () => reject(new Error("Export encoder failed."));
    recorder.onstop = () => {
      activeNodes.forEach((n) => {
        try {
          n.stop();
        } catch {
          // ignore
        }
      });
      audioCtx?.close().catch(() => {});
      if (opts.signal?.aborted) {
        reject(new Error("Export cancelled."));
        return;
      }
      resolve(new Blob(chunks, { type: mimeType }));
    };

    recorder.start(150);
    const startMs = performance.now();

    const step = () => {
      if (opts.signal?.aborted) {
        recorder.stop();
        return;
      }
      const elapsed = Math.min(duration, (performance.now() - startMs) / 1000);
      renderCompositeFrame(
        ctx,
        opts.width,
        opts.height,
        elapsed,
        opts.clips,
        opts.tracksHidden,
        opts.assets,
        opts.mediaCache
      );
      opts.onProgress?.(Math.min(99, Math.round((elapsed / duration) * 100)), elapsed);

      if (elapsed < duration) {
        requestAnimationFrame(step);
      } else {
        opts.onProgress?.(100, duration);
        setTimeout(() => recorder.stop(), 100);
      }
    };

    requestAnimationFrame(step);
  });
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
