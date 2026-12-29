export type CategoryTab =
  | "media"
  | "stock"
  | "audio"
  | "titles"
  | "transitions"
  | "effects"
  | "filters"
  | "stickers"
  | "templates";

export type MediaType = "video" | "image" | "audio" | "scene";

export type SceneThemeId =
  | "castle-trails"
  | "ocean-horizon"
  | "cosmos-nebula"
  | "cyber-rain"
  | "aurora-peaks"
  | "editorial-studio"
  | "desert-sunset"
  | "emerald-forest";

export type CameraMotion =
  | "zoom-in"
  | "zoom-out"
  | "pan-left"
  | "pan-right"
  | "pulse"
  | "drift";

export type FilterId =
  | "none"
  | "teal-orange"
  | "kodak-warm"
  | "noir"
  | "moody-slate"
  | "golden-hour"
  | "vivid-pop"
  | "faded-film"
  | "cool-night"
  | "sepia";

export type LutPresetId =
  | "none"
  | "teal-orange"
  | "noir"
  | "cyberpunk"
  | "blockbuster"
  | "vintage-kodak"
  | "bleach-bypass"
  | "golden-sunset"
  | "moonlit-blue"
  | "emerald-film";

export type EffectId =
  | "none"
  | "vignette"
  | "letterbox"
  | "film-grain"
  | "soft-bloom"
  | "light-leaks"
  | "scanlines"
  | "chromatic"
  | "pulse-glow";

export type TransitionId =
  | "none"
  | "fade"
  | "slide-left"
  | "slide-right"
  | "slide-up"
  | "slide-down"
  | "wipe"
  | "wipe-left"
  | "wipe-up"
  | "wipe-down"
  | "wipe-diagonal"
  | "wipe-circle"
  | "zoom"
  | "zoom-out"
  | "zoom-spin"
  | "flash";

export type TitleStyleId =
  | "lower-third"
  | "bold-opener"
  | "subtitle"
  | "split-headline"
  | "quote-card"
  | "end-credits"
  | "breaking-bar"
  | "minimal-corner";

export type TitleAnimation = "fade" | "slide-up" | "typewriter" | "pop" | "karaoke" | "none";

export type MusicMood = "cinematic" | "lofi" | "corporate" | "upbeat" | "ambient" | "news";

export type AspectRatio = "16:9" | "9:16" | "1:1" | "4:5";

export type TrackKind = "title" | "video" | "audio";

export type StickerId =
  | "subscribe"
  | "arrow"
  | "live"
  | "starburst"
  | "like"
  | "play-badge"
  | "countdown"
  | "location";

export interface MediaAsset {
  id: string;
  name: string;
  type: MediaType;
  folder: "project" | "ai-generated" | "recordings" | "stock";
  duration: number;
  url?: string;
  mimeType?: string;
  sizeBytes?: number;
  width?: number;
  height?: number;
  sceneTheme?: SceneThemeId;
  prompt?: string;
  headline?: string;
  subtitle?: string;
  createdAt: number;
  audioMood?: MusicMood;
  isSfx?: boolean;
  sfxKind?: "whoosh" | "pop" | "impact" | "chime";
  waveform?: number[];
}

export interface TimelineClip {
  id: string;
  trackId: string;
  kind: TrackKind;
  name: string;
  start: number;
  duration: number;
  trimStart: number;
  speed: number;
  volume: number;
  muted: boolean;
  fadeIn: number;
  fadeOut: number;
  opacity: number;
  scale: number;
  offsetX: number;
  offsetY: number;
  rotation: number;
  // Video / Image / Scene
  assetId?: string;
  mediaType?: MediaType;
  sceneTheme?: SceneThemeId;
  cameraMotion?: CameraMotion;
  filter: FilterId;
  brightness: number;
  contrast: number;
  saturation: number;
  effect: EffectId;
  transitionIn: TransitionId;
  transitionDuration: number;
  // Title / Caption / Sticker
  titleText?: string;
  subtitleText?: string;
  titleStyle?: TitleStyleId;
  titleColor?: string;
  titleBg?: string;
  fontSize?: number;
  textAlign?: "left" | "center" | "right";
  posX?: number; // 0 to 100
  posY?: number; // 0 to 100
  titleAnimation?: TitleAnimation;
  stickerId?: StickerId;
  // Audio
  audioMood?: MusicMood;
  autoDuck?: boolean;
  isSfx?: boolean;
  sfxKind?: "whoosh" | "pop" | "impact" | "chime";
  waveform?: number[];
  audioEq?: AudioEqSettings;
  audioCompressor?: AudioCompressorSettings;
  // Custom keyframe motion path
  keyframes?: TransformKeyframe[];
  // Cinema color grading LUT
  lut?: LutPresetId;
  lutIntensity?: number; // 0 to 100
  // Speed ramp curve points
  speedRamp?: SpeedRampPoint[];
  // UI Accent
  color?: string;
}

export type AudioEqPresetId =
  | "flat"
  | "voice-clarity"
  | "podcast-warmth"
  | "music-polish"
  | "bass-boost"
  | "de-mud"
  | "broadcast";

export interface AudioEqSettings {
  preset: AudioEqPresetId;
  lowGain: number; // dB (-12 to +12) at 120Hz shelf
  midGain: number; // dB (-12 to +12) at 1.2kHz peaking
  highGain: number; // dB (-12 to +12) at 8kHz shelf
}

export type AudioCompressorPresetId =
  | "off"
  | "gentle"
  | "voiceover"
  | "podcast"
  | "music-glue"
  | "punch";

export interface AudioCompressorSettings {
  enabled: boolean;
  preset: AudioCompressorPresetId;
  threshold: number; // dB (-48 to 0)
  ratio: number; // 1 to 12
  attack: number; // seconds (0.001 to 0.1)
  release: number; // seconds (0.04 to 0.6)
  makeupGain: number; // dB (0 to 12)
}

export interface SpeedRampPoint {
  id: string;
  progress: number; // 0 to 1 along clip duration
  speed: number; // 0.25 to 4.0 multiplier
}

export type KeyframeEasing = "linear" | "ease-in" | "ease-out" | "ease-in-out";

export interface TransformKeyframe {
  id: string;
  time: number; // seconds relative to clip start
  scale: number;
  offsetX: number; // percentage of frame width (-100 to 100)
  offsetY: number; // percentage of frame height (-100 to 100)
  rotation: number; // degrees
  opacity: number; // 0 to 1
  easing: KeyframeEasing;
}

export interface Track {
  id: string;
  name: string;
  kind: TrackKind;
  muted: boolean;
  locked: boolean;
  hidden: boolean;
  // Multi-track mixer properties (primarily for audio tracks)
  volume?: number; // linear gain 0 to 1.5 (1 = 0 dB)
  pan?: number; // stereo pan -1 (L) to +1 (R)
  solo?: boolean;
}

export interface ProjectSettings {
  name: string;
  resolution: "1920x1080" | "1280x720" | "1080x1920" | "1080x1080" | "1080x1350";
  aspectRatio: AspectRatio;
  fps: 24 | 25 | 30 | 60;
  colorSpace: string;
  sampleRate: number;
}

export interface ProjectState {
  settings: ProjectSettings;
  tracks: Track[];
  clips: TimelineClip[];
  assets: MediaAsset[];
}

export interface AIScriptScene {
  id: string;
  title: string;
  onScreenText: string;
  subtitle?: string;
  narration: string;
  visualPrompt: string;
  visualTheme: SceneThemeId;
  cameraMotion: CameraMotion;
  filter: FilterId;
  transition: TransitionId;
  duration: number;
  voiceAudioUrl?: string;
  voiceAudioBase64?: string;
  customMediaAssetId?: string;
}

export interface AIScriptResult {
  title: string;
  hook: string;
  summary: string;
  musicMood: MusicMood;
  tags?: string[];
  scenes: AIScriptScene[];
}

export function formatTimecode(seconds: number, showFrames = false, fps = 25): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  if (showFrames) {
    const frames = Math.floor((safe - Math.floor(safe)) * fps);
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}:${pad(frames)}`;
  }
  return hrs > 0
    ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}`
    : `${pad(mins)}:${pad(secs)}`;
}

export function formatRulerTime(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function getResolutionDims(res: ProjectSettings["resolution"]): { width: number; height: number } {
  const [w, h] = res.split("x").map(Number);
  return { width: w || 1280, height: h || 720 };
}

export function ratioToResolution(ratio: AspectRatio): ProjectSettings["resolution"] {
  switch (ratio) {
    case "9:16":
      return "1080x1920";
    case "1:1":
      return "1080x1080";
    case "4:5":
      return "1080x1350";
    default:
      return "1920x1080";
  }
}

export function generateId(prefix = "id"): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function generateFakeWaveform(seed: number, count = 48): number[] {
  const vals: number[] = [];
  let x = Math.abs(seed) + 1;
  for (let i = 0; i < count; i++) {
    x = (x * 1664525 + 1013904223) % 4294967296;
    const base = 0.2 + ((x / 4294967296) * 0.72);
    const wave = 0.8 + 0.2 * Math.sin(i * 0.45 + seed);
    vals.push(Math.min(1, Math.max(0.12, base * wave)));
  }
  return vals;
}
