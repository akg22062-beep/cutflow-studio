import { Track } from "../types/editor";

export interface TrackBusNodes {
  gain: GainNode;
  panner: StereoPannerNode;
  analyser: AnalyserNode;
}

export interface MasterBusNodes {
  gain: GainNode;
  splitter: ChannelSplitterNode;
  analyserL: AnalyserNode;
  analyserR: AnalyserNode;
}

export const MIN_DB = -60;
export const MAX_DB = 3.5;

export function linearToDb(gain: number): number {
  if (!Number.isFinite(gain) || gain <= 0.0001) return MIN_DB;
  return Math.max(MIN_DB, Math.min(12, 20 * Math.log10(gain)));
}

export function dbToNormalized(db: number): number {
  const clamped = Math.max(MIN_DB, Math.min(MAX_DB, db));
  // Gentle non-linear curve gives more visual room in the useful -24..+3.5 dB range
  const ratio = (clamped - MIN_DB) / (MAX_DB - MIN_DB);
  return Math.pow(Math.max(0, ratio), 1.65);
}

export function formatDb(db: number): string {
  if (!Number.isFinite(db) || db <= MIN_DB + 1) return "-∞";
  const rounded = Math.abs(db) < 0.05 ? 0 : db;
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(1)}`;
}

export function formatPan(pan: number): string {
  const safe = Math.max(-1, Math.min(1, Number.isFinite(pan) ? pan : 0));
  if (Math.abs(safe) < 0.02) return "C";
  if (safe < 0) return `L${Math.round(-safe * 100)}`;
  return `R${Math.round(safe * 100)}`;
}

export function getEffectiveMutedTrackIds(tracks: Track[]): Set<string> {
  const audioTracks = tracks.filter((t) => t.kind === "audio");
  const hasSolo = audioTracks.some((t) => Boolean(t.solo));
  const muted = new Set<string>();

  for (const t of tracks) {
    if (t.muted) {
      muted.add(t.id);
      continue;
    }
    if (hasSolo && t.kind === "audio" && !t.solo) {
      muted.add(t.id);
    }
  }
  return muted;
}

export function computePeakAndRmsDb(
  analyser: AnalyserNode,
  buffer: Float32Array<ArrayBuffer>
): { peakDb: number; rmsDb: number } {
  analyser.getFloatTimeDomainData(buffer);
  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < buffer.length; i++) {
    const abs = Math.abs(buffer[i]);
    if (abs > peak) peak = abs;
    sumSq += buffer[i] * buffer[i];
  }
  const rms = Math.sqrt(sumSq / Math.max(1, buffer.length));
  return {
    peakDb: linearToDb(peak),
    rmsDb: linearToDb(rms),
  };
}
