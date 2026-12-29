import { MusicMood } from "../types/editor";

/**
 * Generates real royalty-free procedural audio buffers (music & SFX) right in Web Audio
 * so background scores and SFX genuinely play in the preview AND bake cleanly into exported WebM videos.
 */
export function synthesizeMoodWavBuffer(
  audioCtx: BaseAudioContext,
  mood: MusicMood,
  durationSeconds = 12
): AudioBuffer {
  const sampleRate = audioCtx.sampleRate;
  const totalSamples = Math.max(1, Math.floor(sampleRate * durationSeconds));
  const buffer = audioCtx.createBuffer(2, totalSamples, sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  const chordMap: Record<MusicMood, number[][]> = {
    cinematic: [
      [110, 164.81, 220, 261.63], // Am
      [87.31, 130.81, 174.61, 220], // F
      [130.81, 196, 261.63, 329.63], // C
      [98, 146.83, 196, 246.94], // G
    ],
    lofi: [
      [130.81, 164.81, 196, 246.94],
      [110, 130.81, 164.81, 196],
      [146.83, 174.61, 220, 261.63],
      [98, 123.47, 146.83, 174.61],
    ],
    corporate: [
      [130.81, 196, 261.63, 329.63],
      [146.83, 220, 293.66, 369.99],
      [164.81, 246.94, 329.63, 392],
      [130.81, 196, 261.63, 329.63],
    ],
    upbeat: [
      [146.83, 220, 293.66, 369.99],
      [196, 246.94, 293.66, 392],
      [110, 164.81, 220, 277.18],
      [196, 246.94, 293.66, 392],
    ],
    ambient: [
      [82.41, 123.47, 164.81, 196],
      [73.42, 110, 146.83, 185],
    ],
    news: [
      [110, 164.81, 220, 329.63],
      [116.54, 174.61, 233.08, 349.23],
    ],
  };

  const bpmMap: Record<MusicMood, number> = {
    cinematic: 88,
    lofi: 76,
    corporate: 112,
    upbeat: 124,
    ambient: 60,
    news: 120,
  };

  const chords = chordMap[mood] || chordMap.cinematic;
  const bpm = bpmMap[mood] || 96;
  const beatDur = 60 / bpm;
  const barDur = beatDur * 4;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const barIdx = Math.floor(t / barDur) % chords.length;
    const barPos = (t % barDur) / barDur;
    const chord = chords[barIdx];

    // Warm pad voice
    let pad = 0;
    const padEnv = Math.sin(Math.min(1, barPos * 3) * (Math.PI / 2)) * (0.72 + 0.28 * (1 - barPos));
    for (let c = 0; c < chord.length; c++) {
      const f = chord[c];
      pad += Math.sin(2 * Math.PI * f * t + c * 0.2) * (0.14 / chord.length);
      pad += Math.sin(2 * Math.PI * (f * 1.003) * t) * (0.06 / chord.length);
    }

    // Gentle pulse kick / bass for rhythmic moods
    let pulse = 0;
    if (mood !== "ambient") {
      const beatPos = (t % beatDur) / beatDur;
      const kick = Math.exp(-beatPos * 14) * Math.sin(2 * Math.PI * (55 + 65 * Math.exp(-beatPos * 18)) * (t % beatDur));
      pulse = kick * (mood === "upbeat" || mood === "news" ? 0.22 : 0.14);
    }

    // Subtle arpeggio sparkle
    let arp = 0;
    if (mood === "corporate" || mood === "upbeat" || mood === "news") {
      const eighth = Math.floor(t / (beatDur / 2));
      const eighthPos = (t % (beatDur / 2)) / (beatDur / 2);
      const noteFreq = chord[eighth % chord.length] * 2;
      arp = Math.sin(2 * Math.PI * noteFreq * t) * Math.exp(-eighthPos * 8) * 0.06;
    }

    const fade = Math.min(1, t / 0.4) * Math.min(1, (durationSeconds - t) / 0.6);
    const val = (pad * padEnv + pulse + arp) * fade;
    const pan = 0.04 * Math.sin(t * 0.9);
    left[i] = Math.max(-0.95, Math.min(0.95, val * (1 - pan)));
    right[i] = Math.max(-0.95, Math.min(0.95, val * (1 + pan)));
  }

  return buffer;
}

export function synthesizeSfxBuffer(
  audioCtx: BaseAudioContext,
  kind: "whoosh" | "pop" | "impact" | "chime"
): AudioBuffer {
  const sr = audioCtx.sampleRate;
  const dur = kind === "pop" ? 0.45 : kind === "impact" ? 1.8 : 1.3;
  const len = Math.floor(sr * dur);
  const buf = audioCtx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);

  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const p = t / dur;
    if (kind === "whoosh") {
      const env = Math.sin(p * Math.PI);
      const noise = (Math.random() * 2 - 1) * 0.35;
      data[i] = noise * env * (0.4 + 0.6 * Math.sin(2 * Math.PI * (80 + p * 280) * t));
    } else if (kind === "pop") {
      const freq = 620 * Math.exp(-p * 10);
      data[i] = Math.sin(2 * Math.PI * freq * t) * Math.exp(-p * 14) * 0.55;
    } else if (kind === "impact") {
      const freq = 110 * Math.exp(-p * 4) + 34;
      data[i] = Math.sin(2 * Math.PI * freq * t) * Math.exp(-p * 3.2) * 0.65;
    } else {
      const env = Math.exp(-p * 4);
      data[i] = (Math.sin(2 * Math.PI * 523.25 * t) + 0.5 * Math.sin(2 * Math.PI * 783.99 * t)) * env * 0.3;
    }
  }
  return buf;
}

/**
 * Generates an instant offline WAV Blob URL from a procedural music mood or SFX
 * so it can be played as a standard <audio> element and exported cleanly.
 */
export function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length * numChannels * 2 + 44;
  const view = new DataView(new ArrayBuffer(length));

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, length - 8, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, length - 44, true);

  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([view.buffer], { type: "audio/wav" });
}
