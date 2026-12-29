import { TimelineClip } from "../types/editor";

/**
 * Decodes real audio peaks from any Blob or URL using Web Audio API.
 * Returns normalized 0.08..1.0 amplitudes suitable for crisp timeline waveforms.
 */
export async function extractRealWaveform(source: Blob | string, buckets = 64): Promise<number[] | null> {
  let ctx: AudioContext | null = null;
  try {
    const ab = typeof source === "string" ? await (await fetch(source)).arrayBuffer() : await source.arrayBuffer();
    ctx = new AudioContext();
    const audioBuf = await ctx.decodeAudioData(ab.slice(0));
    const channel = audioBuf.getChannelData(0);
    const total = channel.length;
    const blockSize = Math.max(1, Math.floor(total / buckets));
    const peaks: number[] = [];
    let maxPeak = 0.001;

    for (let i = 0; i < buckets; i++) {
      const start = i * blockSize;
      const end = Math.min(total, start + blockSize);
      let peak = 0;
      const step = Math.max(1, Math.floor((end - start) / 128));
      for (let j = start; j < end; j += step) {
        const v = Math.abs(channel[j]);
        if (v > peak) peak = v;
      }
      peaks.push(peak);
      if (peak > maxPeak) maxPeak = peak;
    }

    return peaks.map((p) => Math.max(0.08, Math.min(1, p / maxPeak)));
  } catch {
    return null;
  } finally {
    if (ctx) {
      ctx.close().catch(() => {});
    }
  }
}

export interface DuckWindow {
  start: number;
  end: number;
}

/**
 * Returns active voiceover/speech clip windows used for automatic music ducking.
 */
export function getVoiceoverDuckWindows(clips: TimelineClip[], tracksMuted: Set<string>): DuckWindow[] {
  return clips
    .filter(
      (c) =>
        c.kind === "audio" &&
        !c.muted &&
        !tracksMuted.has(c.trackId) &&
        !c.audioMood &&
        !c.isSfx &&
        c.duration > 0.2
    )
    .map((c) => ({ start: c.start, end: c.start + c.duration }))
    .sort((a, b) => a.start - b.start);
}

/**
 * Computes the music volume multiplier at a given timeline timestamp when auto-ducking is enabled.
 */
export function getDuckMultiplierAtTime(time: number, windows: DuckWindow[], duckAmount = 0.28): number {
  const ramp = 0.25;
  let minMult = 1;
  for (const w of windows) {
    if (time >= w.start && time <= w.end) {
      return duckAmount;
    }
    if (time >= w.start - ramp && time < w.start) {
      const p = (time - (w.start - ramp)) / ramp;
      minMult = Math.min(minMult, 1 - p * (1 - duckAmount));
    } else if (time > w.end && time <= w.end + ramp) {
      const p = (time - w.end) / ramp;
      minMult = Math.min(minMult, duckAmount + p * (1 - duckAmount));
    }
  }
  return minMult;
}

function pad2(n: number): string {
  return String(Math.floor(Math.max(0, n))).padStart(2, "0");
}

function formatSrtTime(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${pad2(h)}:${pad2(m)}:${pad2(s)},${String(Math.min(999, ms)).padStart(3, "0")}`;
}

/**
 * Generates standard SubRip (.srt) subtitles from timeline title/caption clips.
 */
export function generateSrtFromClips(clips: TimelineClip[]): string {
  const textClips = clips
    .filter((c) => c.kind === "title" && !c.stickerId && (c.titleText || c.subtitleText))
    .sort((a, b) => a.start - b.start);

  return textClips
    .map((clip, idx) => {
      const lines = [clip.titleText?.trim(), clip.subtitleText?.trim()].filter(Boolean).join("\n");
      return `${idx + 1}\n${formatSrtTime(clip.start)} --> ${formatSrtTime(clip.start + clip.duration)}\n${lines}`;
    })
    .join("\n\n");
}

export interface ParsedSrtCue {
  start: number;
  duration: number;
  text: string;
}

function parseSrtTimestamp(ts: string): number {
  const match = ts.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  if (!match) return 0;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) + Number(match[4]) / 1000;
}

export function parseSrtText(raw: string): ParsedSrtCue[] {
  const blocks = raw.replace(/\r\n/g, "\n").trim().split(/\n{2,}/);
  const cues: ParsedSrtCue[] = [];
  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const arrowIdx = lines.findIndex((l) => l.includes("-->"));
    if (arrowIdx === -1) continue;
    const [a, b] = lines[arrowIdx].split("-->");
    const start = parseSrtTimestamp(a);
    const end = parseSrtTimestamp(b);
    const text = lines.slice(arrowIdx + 1).join(" ").trim();
    if (text && end > start) {
      cues.push({ start, duration: Math.max(0.5, end - start), text });
    }
  }
  return cues;
}
