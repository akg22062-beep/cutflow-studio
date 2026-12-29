import {
  AudioCompressorPresetId,
  AudioCompressorSettings,
  AudioEqPresetId,
  AudioEqSettings,
  TimelineClip,
} from "../types/editor";

export const EQ_PRESETS: Array<{
  id: AudioEqPresetId;
  label: string;
  lowGain: number;
  midGain: number;
  highGain: number;
}> = [
  { id: "flat", label: "Flat", lowGain: 0, midGain: 0, highGain: 0 },
  { id: "voice-clarity", label: "Voice Clarity", lowGain: -3, midGain: 3.5, highGain: 4 },
  { id: "podcast-warmth", label: "Warmth", lowGain: 4.5, midGain: -1.5, highGain: 2.5 },
  { id: "music-polish", label: "Music Polish", lowGain: 3, midGain: -1, highGain: 3.5 },
  { id: "bass-boost", label: "Bass Boost", lowGain: 7, midGain: -1, highGain: 1 },
  { id: "de-mud", label: "De-Mud", lowGain: -5.5, midGain: -2, highGain: 2.5 },
  { id: "broadcast", label: "Broadcast", lowGain: 2.5, midGain: 4, highGain: 5 },
];

export const COMPRESSOR_PRESETS: Array<{
  id: AudioCompressorPresetId;
  label: string;
  enabled: boolean;
  threshold: number;
  ratio: number;
  attack: number;
  release: number;
  makeupGain: number;
}> = [
  { id: "off", label: "Off", enabled: false, threshold: -18, ratio: 2, attack: 0.015, release: 0.2, makeupGain: 0 },
  { id: "gentle", label: "Gentle", enabled: true, threshold: -18, ratio: 2.2, attack: 0.02, release: 0.22, makeupGain: 2 },
  { id: "voiceover", label: "Voiceover", enabled: true, threshold: -22, ratio: 4, attack: 0.008, release: 0.16, makeupGain: 4.5 },
  { id: "podcast", label: "Podcast", enabled: true, threshold: -26, ratio: 5.5, attack: 0.005, release: 0.18, makeupGain: 6.5 },
  { id: "music-glue", label: "Music Glue", enabled: true, threshold: -16, ratio: 2.8, attack: 0.028, release: 0.28, makeupGain: 2.5 },
  { id: "punch", label: "Punch", enabled: true, threshold: -24, ratio: 6.5, attack: 0.012, release: 0.12, makeupGain: 5.5 },
];

export const DEFAULT_EQ: AudioEqSettings = {
  preset: "flat",
  lowGain: 0,
  midGain: 0,
  highGain: 0,
};

export const DEFAULT_COMPRESSOR: AudioCompressorSettings = {
  enabled: false,
  preset: "off",
  threshold: -20,
  ratio: 3.5,
  attack: 0.01,
  release: 0.18,
  makeupGain: 0,
};

export function hasActiveMastering(clip: TimelineClip): { hasEq: boolean; hasComp: boolean } {
  const eq = clip.audioEq;
  const comp = clip.audioCompressor;
  const hasEq = Boolean(
    eq && (Math.abs(eq.lowGain) > 0.1 || Math.abs(eq.midGain) > 0.1 || Math.abs(eq.highGain) > 0.1)
  );
  const hasComp = Boolean(comp && comp.enabled);
  return { hasEq, hasComp };
}

/**
 * Smooth analytical approximation of our 3-band EQ response (dB) at a given frequency
 * for crisp real-time SVG graphing in the Inspector.
 */
export function sampleEqResponseDb(eq: AudioEqSettings, freqHz: number): number {
  const logF = Math.log10(Math.max(20, Math.min(20000, freqHz)));
  // Low shelf centered around 120Hz (log10 ~ 2.08)
  const lowWeight = 1 / (1 + Math.exp((logF - 2.35) * 4.2));
  // Mid peaking bell centered around 1200Hz (log10 ~ 3.08)
  const midDist = (logF - 3.08) / 0.42;
  const midWeight = Math.exp(-midDist * midDist);
  // High shelf centered around 8000Hz (log10 ~ 3.90)
  const highWeight = 1 / (1 + Math.exp((3.62 - logF) * 4.2));
  return eq.lowGain * lowWeight + eq.midGain * midWeight + eq.highGain * highWeight;
}

/**
 * Builds a live Web Audio 3-band EQ + DynamicsCompressor + makeup gain chain
 * shared identically by live playback and WebM video export.
 */
export function buildMasteringChain(
  ctx: AudioContext,
  clip: TimelineClip
): { input: AudioNode; output: AudioNode } | null {
  const { hasEq, hasComp } = hasActiveMastering(clip);
  if (!hasEq && !hasComp) return null;

  const eq = clip.audioEq || DEFAULT_EQ;
  const comp = clip.audioCompressor || DEFAULT_COMPRESSOR;

  const low = ctx.createBiquadFilter();
  low.type = "lowshelf";
  low.frequency.value = 120;
  low.gain.value = Math.max(-15, Math.min(15, eq.lowGain || 0));

  const mid = ctx.createBiquadFilter();
  mid.type = "peaking";
  mid.frequency.value = 1200;
  mid.Q.value = 1.1;
  mid.gain.value = Math.max(-15, Math.min(15, eq.midGain || 0));

  const high = ctx.createBiquadFilter();
  high.type = "highshelf";
  high.frequency.value = 8000;
  high.gain.value = Math.max(-15, Math.min(15, eq.highGain || 0));

  low.connect(mid);
  mid.connect(high);

  if (comp.enabled) {
    const dyn = ctx.createDynamicsCompressor();
    dyn.threshold.value = Math.max(-60, Math.min(0, comp.threshold));
    dyn.knee.value = 12;
    dyn.ratio.value = Math.max(1, Math.min(20, comp.ratio));
    dyn.attack.value = Math.max(0.001, Math.min(0.5, comp.attack));
    dyn.release.value = Math.max(0.02, Math.min(1, comp.release));

    const makeup = ctx.createGain();
    makeup.gain.value = Math.pow(10, Math.max(0, Math.min(18, comp.makeupGain || 0)) / 20);

    high.connect(dyn);
    dyn.connect(makeup);
    return { input: low, output: makeup };
  }

  return { input: low, output: high };
}
