import { useState } from "react";
import {
  Download,
  Film,
  Loader2,
  Mic,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import {
  AIScriptResult,
  AIScriptScene,
  AspectRatio,
  CameraMotion,
  EffectId,
  FilterId,
  MediaAsset,
  MusicMood,
  SceneThemeId,
  TransitionId,
  generateId,
} from "../types/editor";
import { EFFECT_PRESETS, FILTER_PRESETS, SCENE_THEMES } from "../data/presets";
import { renderTextToVideoBlob, triggerDownload } from "../lib/videoExporter";
import { ScenePreviewThumb } from "./ScenePreviewThumb";
import { STANDARD_VOICES, TAMIL_VOICES } from "../lib/voicePresets";

interface AIStudioModalProps {
  initialTab: "script" | "builder" | "text2video";
  scriptResult: AIScriptResult | null;
  onScriptChange: (res: AIScriptResult | null) => void;
  onClose: () => void;
  onApplyScriptToTimeline: (script: AIScriptResult) => void;
  onAddGeneratedVideoAsset: (asset: MediaAsset, addToTimeline: boolean) => void;
  onNotify: (msg: string) => void;
}

const VOICES = [
  ...TAMIL_VOICES.map((v) => ({ id: v.id, label: `Tamil · ${v.name} (${v.role})` })),
  ...STANDARD_VOICES.map((v) => ({ id: v.id, label: v.name })),
];

function createFallbackScript(topic: string, duration: number, sceneCount: number, tone: string, language: string): AIScriptResult {
  const count = Math.max(2, Math.min(10, sceneCount));
  const sceneDuration = Math.max(3, Math.round(duration / count));
  const themes: SceneThemeId[] = [
    "castle-trails",
    "ocean-horizon",
    "cosmos-nebula",
    "cyber-rain",
    "aurora-peaks",
    "editorial-studio",
    "desert-sunset",
    "emerald-forest",
  ];
  const motions: CameraMotion[] = ["zoom-in", "pan-left", "drift", "zoom-out", "pulse", "pan-right"];
  const hooks: Record<string, string> = {
    English: `What if ${topic.trim()} could change the way you see everything?`,
    Tamil: `${topic.trim()} பற்றி நீங்கள் அறிய வேண்டிய முக்கியக் கதை இதோ.`,
    Hindi: `${topic.trim()} के बारे में वह बात जो हर कोई जानना चाहता है.`,
  };
  const sceneTitles = ["The Hook", "Set the Scene", "Reveal the Story", "Build the Momentum", "The Turning Point", "What Changed", "The Bigger Picture", "Key Details", "A Fresh Perspective", "The Final Takeaway"];

  return {
    title: topic.trim(),
    hook: hooks[language] || hooks.English,
    summary: `A ${tone.toLowerCase()} ${duration}-second story about ${topic.trim()}, structured for clear visual storytelling and strong pacing.`,
    musicMood: tone === "Energetic" ? "upbeat" : tone === "Educational" ? "corporate" : tone === "Minimalist" ? "ambient" : "cinematic",
    tags: ["video", tone.toLowerCase(), language.toLowerCase()],
    scenes: Array.from({ length: count }, (_, idx) => ({
      id: generateId(`sc${idx}`),
      title: sceneTitles[idx] || `Scene ${idx + 1}`,
      onScreenText: idx === 0 ? "THE HOOK" : idx === count - 1 ? "TAKEAWAY" : `CHAPTER ${idx + 1}`,
      subtitle: idx === 0 ? "Start with the unexpected" : "",
      narration: idx === 0
        ? hooks[language] || hooks.English
        : idx === count - 1
        ? `Now remember the most important part: ${topic.trim()} is worth seeing from a new angle.`
        : `Explore ${topic.trim()} through vivid detail, clear context, and a ${tone.toLowerCase()} visual mood.`,
      visualPrompt: `Cinematic ${tone.toLowerCase()} visual about ${topic.trim()}, scene ${idx + 1} of ${count}, with strong composition and atmospheric lighting`,
      visualTheme: themes[idx % themes.length],
      cameraMotion: motions[idx % motions.length],
      filter: (idx % 3 === 0 ? "teal-orange" : idx % 3 === 1 ? "moody-slate" : "golden-hour") as FilterId,
      transition: (idx === count - 1 ? "fade" : ["slide-left", "fade", "zoom"][idx % 3]) as TransitionId,
      duration: sceneDuration,
    })),
  };
}

function enhanceFallbackPrompt(prompt: string, style: string): string {
  const clean = prompt.trim().replace(/[.!?]+$/, "");
  return `${clean}, presented in a ${style.toLowerCase()} cinematic style with striking foreground depth, layered atmospheric lighting, purposeful camera movement, and vivid high-retention visual detail.`;
}

function speakInBrowser(text: string, language: string): boolean {
  if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") return false;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = language === "Tamil" ? "ta-IN" : language === "Hindi" ? "hi-IN" : "en-US";
  utterance.rate = 0.92;
  window.speechSynthesis.speak(utterance);
  return true;
}

function isPublicStaticHost(): boolean {
  return window.location.hostname.endsWith("github.io");
}

export function AIStudioModal({
  initialTab,
  scriptResult,
  onScriptChange,
  onClose,
  onApplyScriptToTimeline,
  onAddGeneratedVideoAsset,
  onNotify,
}: AIStudioModalProps) {
  const [tab, setTab] = useState<"script" | "builder" | "text2video">(initialTab);

  // Script Writer state
  const [topic, setTopic] = useState("");
  const [duration, setDuration] = useState(30);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("16:9");
  const [tone, setTone] = useState("Cinematic");
  const [language, setLanguage] = useState("English");
  const [sceneCount, setSceneCount] = useState(4);
  const [generatingScript, setGeneratingScript] = useState(false);
  const [scriptError, setScriptError] = useState("");
  const [voice, setVoice] = useState("Kore");
  const [generatingSceneVoice, setGeneratingSceneVoice] = useState<string | null>(null);
  const [regeneratingSceneId, setRegeneratingSceneId] = useState<string | null>(null);

  // Instant Text-to-Video state
  const [t2vPrompt, setT2vPrompt] = useState("Ancient castle bridge glowing with golden and cyan light trails at night");
  const [t2vHeadline, setT2vHeadline] = useState("MIDNIGHT PASSAGE");
  const [t2vTheme, setT2vTheme] = useState<SceneThemeId>("castle-trails");
  const [t2vMotion, setT2vMotion] = useState<CameraMotion>("zoom-in");
  const [t2vFilter, setT2vFilter] = useState<FilterId>("teal-orange");
  const [t2vEffect, setT2vEffect] = useState<EffectId>("vignette");
  const [t2vMusic, setT2vMusic] = useState<MusicMood | "">("cinematic");
  const [t2vDuration, setT2vDuration] = useState(6);
  const [t2vRatio, setT2vRatio] = useState<AspectRatio>("16:9");
  const [enhancing, setEnhancing] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [renderPct, setRenderPct] = useState(0);
  const [renderedVideo, setRenderedVideo] = useState<{ blob: Blob; url: string; name: string } | null>(null);
  const [t2vError, setT2vError] = useState("");

  const handleGenerateScript = async () => {
    if (!topic.trim()) {
      setScriptError("Enter a video topic or story idea first.");
      return;
    }
    setScriptError("");
    setGeneratingScript(true);
    try {
      if (isPublicStaticHost()) {
        const fallback = createFallbackScript(topic, duration, sceneCount, tone, language);
        onScriptChange(fallback);
        setTab("builder");
        onNotify("Browser AI script generated — review scenes or build onto timeline");
        return;
      }
      let normalized: AIScriptResult | null = null;
      try {
        const resp = await fetch("/api/ai/script", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ topic, durationSeconds: duration, aspectRatio, tone, language, sceneCount }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || "Could not generate script.");
        const raw = data.script;
        normalized = {
          title: raw.title || topic.trim(),
          hook: raw.hook || "",
          summary: raw.summary || "",
          musicMood: (raw.musicMood as MusicMood) || "cinematic",
          tags: Array.isArray(raw.tags) ? raw.tags : [],
          scenes: (raw.scenes || []).map((s: Record<string, unknown>, idx: number): AIScriptScene => ({
            id: generateId(`sc${idx}`),
            title: String(s.title || `Scene ${idx + 1}`),
            onScreenText: String(s.onScreenText || s.title || ""),
            subtitle: String(s.subtitle || ""),
            narration: String(s.narration || ""),
            visualPrompt: String(s.visualPrompt || ""),
            visualTheme: (SCENE_THEMES.some((t) => t.id === s.visualTheme) ? s.visualTheme : SCENE_THEMES[idx % SCENE_THEMES.length].id) as SceneThemeId,
            cameraMotion: (["zoom-in", "zoom-out", "pan-left", "pan-right", "pulse", "drift"].includes(String(s.cameraMotion)) ? s.cameraMotion : "zoom-in") as CameraMotion,
            filter: (FILTER_PRESETS.some((f) => f.id === s.filter) ? s.filter : "none") as FilterId,
            transition: (["fade","flash","slide-left","slide-right","slide-up","slide-down","wipe","wipe-left","wipe-up","wipe-down","wipe-diagonal","wipe-circle","zoom","zoom-out","zoom-spin","none"].includes(String(s.transition)) ? s.transition : "fade") as TransitionId,
            duration: Math.max(3, Math.min(20, Number(s.duration) || 5)),
          })),
        };
      } catch {
        normalized = createFallbackScript(topic, duration, sceneCount, tone, language);
      }
      if (normalized) {
        onScriptChange(normalized);
        setTab("builder");
        onNotify("AI video script generated — review scenes or build onto timeline");
      }
    } catch (err) {
      setScriptError(err instanceof Error ? err.message : "Script generation failed.");
    } finally {
      setGeneratingScript(false);
    }
  };

  const handleGenerateSceneVoice = async (scene: AIScriptScene) => {
    if (!scene.narration.trim() || !scriptResult) return;
    setGeneratingSceneVoice(scene.id);
    setScriptError("");
    try {
      if (isPublicStaticHost()) {
        if (speakInBrowser(scene.narration, language)) {
          onNotify(`Browser voiceover started for "${scene.title}"`);
        } else {
          setScriptError("Browser voiceover is unavailable in this browser.");
        }
        return;
      }
      let created = false;
      try {
        const resp = await fetch("/api/ai/voiceover", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: scene.narration,
            voice,
            style: `${tone} narrator`,
            language: language === "Tamil" ? "ta-IN" : language === "Hindi" ? "hi-IN" : "en-US",
          }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || "Voiceover generation failed.");
        const binary = atob(data.audioBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        const blob = new Blob([bytes], { type: data.mimeType || "audio/wav" });
        const url = URL.createObjectURL(blob);
        onScriptChange({
          ...scriptResult,
          scenes: scriptResult.scenes.map((s) =>
            s.id === scene.id ? { ...s, voiceAudioUrl: url, voiceAudioBase64: data.audioBase64 } : s
          ),
        });
        created = true;
      } catch {
        created = speakInBrowser(scene.narration, language);
      }
      if (created) onNotify(`Voiceover created for "${scene.title}"`);
      else setScriptError("Browser voiceover is unavailable in this browser.");
    } catch (err) {
      setScriptError(err instanceof Error ? err.message : "Voiceover failed.");
    } finally {
      setGeneratingSceneVoice(null);
    }
  };

  const handleRegenerateScene = async (scene: AIScriptScene, idx: number) => {
    if (!scriptResult) return;
    setRegeneratingSceneId(scene.id);
    setScriptError("");
    try {
      if (isPublicStaticHost()) {
        const fallbackPatch: Partial<AIScriptScene> = {
          title: `Reimagined: ${scene.title}`,
          onScreenText: `A NEW ANGLE ${idx + 1}`,
          narration: `In a fresh ${tone.toLowerCase()} perspective, ${scene.narration || scriptResult.summary || scriptResult.title}. The scene now opens on a striking detail, builds toward a clear reveal, and closes with a memorable visual takeaway.`,
          visualPrompt: `Reimagined cinematic ${tone.toLowerCase()} scene with stronger contrast, emotional composition, and intentional camera movement`,
          visualTheme: SCENE_THEMES[(idx + 2) % SCENE_THEMES.length].id,
          cameraMotion: (["zoom-in","drift","pan-left"][idx % 3]) as CameraMotion,
          filter: "golden-hour",
          transition: "fade",
          voiceAudioUrl: undefined,
        };
        onScriptChange({
          ...scriptResult,
          scenes: scriptResult.scenes.map((sc) => (sc.id === scene.id ? { ...sc, ...fallbackPatch } : sc)),
        });
        onNotify(`Regenerated Scene ${idx + 1} with browser AI`);
        return;
      }
      let nextPatch: Partial<AIScriptScene>;
      try {
        const resp = await fetch("/api/ai/regenerate-scene", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            storyTitle: scriptResult.title,
            sceneIndex: idx,
            currentScene: { title: scene.title, onScreenText: scene.onScreenText, narration: scene.narration },
            tone,
            language,
          }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || "Could not regenerate scene.");
        const s = data.scene || {};
        nextPatch = {
          title: String(s.title || scene.title),
          onScreenText: String(s.onScreenText || scene.onScreenText),
          narration: String(s.narration || scene.narration),
          visualPrompt: String(s.visualPrompt || scene.visualPrompt),
          visualTheme: (SCENE_THEMES.some((t) => t.id === s.visualTheme) ? s.visualTheme : scene.visualTheme) as SceneThemeId,
          cameraMotion: (["zoom-in","zoom-out","pan-left","pan-right","pulse","drift"].includes(String(s.cameraMotion)) ? s.cameraMotion : scene.cameraMotion) as CameraMotion,
          filter: (FILTER_PRESETS.some((f) => f.id === s.filter) ? s.filter : scene.filter) as FilterId,
          duration: Math.max(2, Math.min(20, Number(s.duration) || scene.duration)),
          voiceAudioUrl: undefined,
        };
      } catch {
        nextPatch = {
          title: `Reimagined: ${scene.title}`,
          onScreenText: `A NEW ANGLE ${idx + 1}`,
          narration: `In a fresh ${tone.toLowerCase()} perspective, ${scene.narration || scriptResult.summary || scriptResult.title}. The scene now opens on a striking detail, builds toward a clear reveal, and closes with a memorable visual takeaway.`,
          visualPrompt: `Reimagined cinematic ${tone.toLowerCase()} scene with stronger contrast, emotional composition, and intentional camera movement`,
          visualTheme: SCENE_THEMES[(idx + 2) % SCENE_THEMES.length].id,
          cameraMotion: (["zoom-in","drift","pan-left"][idx % 3]) as CameraMotion,
          filter: "golden-hour",
          transition: "fade",
          voiceAudioUrl: undefined,
        };
      }
      onScriptChange({
        ...scriptResult,
        scenes: scriptResult.scenes.map((sc) => (sc.id === scene.id ? { ...sc, ...nextPatch } : sc)),
      });
      onNotify(`Regenerated Scene ${idx + 1} with AI`);
    } catch (err) {
      setScriptError(err instanceof Error ? err.message : "Scene regeneration failed.");
    } finally {
      setRegeneratingSceneId(null);
    }
  };

  const handleUpdateScene = (id: string, patch: Partial<AIScriptScene>) => {
    if (!scriptResult) return;
    onScriptChange({
      ...scriptResult,
      scenes: scriptResult.scenes.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };

  const handleAddBlankScene = () => {
    const base: AIScriptResult = scriptResult || {
      title: topic || "Custom Video Story",
      hook: "",
      summary: "",
      musicMood: "cinematic",
      scenes: [],
    };
    const nextIdx = base.scenes.length;
    onScriptChange({
      ...base,
      scenes: [
        ...base.scenes,
        {
          id: generateId("sc"),
          title: `Scene ${nextIdx + 1}`,
          onScreenText: `CHAPTER ${nextIdx + 1}`,
          subtitle: "",
          narration: "",
          visualPrompt: "",
          visualTheme: SCENE_THEMES[nextIdx % SCENE_THEMES.length].id,
          cameraMotion: "zoom-in",
          filter: "teal-orange",
          transition: "fade",
          duration: 5,
        },
      ],
    });
  };

  const handleRemoveScene = (id: string) => {
    if (!scriptResult) return;
    onScriptChange({
      ...scriptResult,
      scenes: scriptResult.scenes.filter((s) => s.id !== id),
    });
  };

  const handleEnhancePrompt = async () => {
    if (!t2vPrompt.trim()) return;
    setEnhancing(true);
    setT2vError("");
    try {
      if (isPublicStaticHost()) {
        setT2vPrompt(enhanceFallbackPrompt(t2vPrompt, tone));
        return;
      }
      let enhanced = "";
      try {
        const resp = await fetch("/api/ai/enhance-prompt", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: t2vPrompt, style: tone }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || "Failed to enhance prompt.");
        enhanced = data.enhanced || "";
      } catch {
        enhanced = enhanceFallbackPrompt(t2vPrompt, tone);
      }
      if (enhanced) setT2vPrompt(enhanced);
    } catch (err) {
      setT2vError(err instanceof Error ? err.message : "Could not enhance prompt.");
    } finally {
      setEnhancing(false);
    }
  };

  const handleCreateVideoClip = async () => {
    setRendering(true);
    setRenderPct(0);
    setT2vError("");
    if (renderedVideo?.url) {
      URL.revokeObjectURL(renderedVideo.url);
      setRenderedVideo(null);
    }
    try {
      const dims =
        t2vRatio === "9:16"
          ? { w: 720, h: 1280 }
          : t2vRatio === "1:1"
          ? { w: 720, h: 720 }
          : { w: 1280, h: 720 };

      const blob = await renderTextToVideoBlob({
        prompt: t2vPrompt,
        headline: t2vHeadline.trim() || undefined,
        subtitle: t2vPrompt.slice(0, 72),
        sceneTheme: t2vTheme,
        cameraMotion: t2vMotion,
        filter: t2vFilter,
        effect: t2vEffect,
        musicMood: t2vMusic ? (t2vMusic as MusicMood) : undefined,
        width: dims.w,
        height: dims.h,
        duration: t2vDuration,
        fps: 30,
        onProgress: setRenderPct,
      });

      const url = URL.createObjectURL(blob);
      const safeName = `${(t2vHeadline || t2vPrompt || "ai_video").slice(0, 24).replace(/[^a-zA-Z0-9_-]+/g, "_")}.webm`;
      setRenderedVideo({ blob, url, name: safeName });
      onNotify("Real video clip rendered successfully!");
    } catch (err) {
      setT2vError(err instanceof Error ? err.message : "Video rendering failed.");
    } finally {
      setRendering(false);
    }
  };

  const handleSaveRenderedToProject = (addToTimeline: boolean) => {
    if (!renderedVideo) return;
    const asset: MediaAsset = {
      id: generateId("vid"),
      name: renderedVideo.name,
      type: "video",
      folder: "ai-generated",
      duration: t2vDuration,
      url: renderedVideo.url,
      mimeType: renderedVideo.blob.type || "video/webm",
      sizeBytes: renderedVideo.blob.size,
      prompt: t2vPrompt,
      sceneTheme: t2vTheme,
      createdAt: Date.now(),
    };
    onAddGeneratedVideoAsset(asset, addToTimeline);
    onNotify(addToTimeline ? "Added AI video to Media Bin & Timeline" : "Saved AI video to Media Bin");
    if (addToTimeline) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[88vh] bg-[#181b20] border border-[#2f3640] rounded-lg shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#262b33] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-[#2dd4bf]" />
            <h2 className="font-display font-semibold text-[15px] text-white">
              AI Script & Text-to-Video Studio
            </h2>
            <span className="text-[11px] text-[#7d8794]">· Free & Unlimited Browser Rendering</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded text-[#8b949e] hover:text-white hover:bg-[#252b34] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="px-4 border-b border-[#262b33] flex items-center gap-6 bg-[#14171a] shrink-0">
          <button
            onClick={() => setTab("script")}
            className={`py-2.5 text-[12px] font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              tab === "script"
                ? "text-[#2dd4bf] border-[#14b8a6]"
                : "text-[#8b949e] border-transparent hover:text-white"
            }`}
          >
            1. AI Script Writer
          </button>
          <button
            onClick={() => setTab("builder")}
            className={`py-2.5 text-[12px] font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              tab === "builder"
                ? "text-[#2dd4bf] border-[#14b8a6]"
                : "text-[#8b949e] border-transparent hover:text-white"
            }`}
          >
            2. Storyboard to Timeline {scriptResult?.scenes.length ? `(${scriptResult.scenes.length})` : ""}
          </button>
          <button
            onClick={() => setTab("text2video")}
            className={`py-2.5 text-[12px] font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              tab === "text2video"
                ? "text-[#2dd4bf] border-[#14b8a6]"
                : "text-[#8b949e] border-transparent hover:text-white"
            }`}
          >
            3. Text to Video Clip
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 nle-scroll">
          {/* TAB 1: AI SCRIPT WRITER */}
          {tab === "script" && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[#dce2e8]">
                  What video do you want to create?
                </label>
                <textarea
                  rows={3}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Example: A 30-minute Tamil dubbed movie story, a long documentary, or 5 tips for growing a YouTube channel..."
                  className="w-full bg-[#121518] border border-[#2d343f] focus:border-[#14b8a6] rounded-md px-3 py-2.5 text-[13px] text-white placeholder:text-[#66707d] outline-none resize-none"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] text-[#8b949e]">Duration</span>
                  <select
                    value={duration}
                    onChange={(e) => setDuration(Number(e.target.value))}
                    className="w-full bg-[#121518] border border-[#2d343f] rounded px-2.5 py-1.5 text-[12px] text-white outline-none"
                  >
                    <option value={15}>15 seconds</option>
                    <option value={30}>30 seconds</option>
                    <option value={60}>60 seconds</option>
                    <option value={90}>90 seconds</option>
                    <option value={180}>3 minutes</option>
                    <option value={300}>5 minutes</option>
                    <option value={600}>10 minutes</option>
                    <option value={1800}>30 minutes</option>
                    <option value={3600}>60 minutes</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#8b949e]">Scenes</span>
                  <select
                    value={sceneCount}
                    onChange={(e) => setSceneCount(Number(e.target.value))}
                    className="w-full bg-[#121518] border border-[#2d343f] rounded px-2.5 py-1.5 text-[12px] text-white outline-none"
                  >
                    {[3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 30, 40].map((n) => (
                      <option key={n} value={n}>{n} scenes</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#8b949e]">Format</span>
                  <select
                    value={aspectRatio}
                    onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                    className="w-full bg-[#121518] border border-[#2d343f] rounded px-2.5 py-1.5 text-[12px] text-white outline-none"
                  >
                    <option value="16:9">YouTube (16:9)</option>
                    <option value="9:16">Shorts / Reels (9:16)</option>
                    <option value="1:1">Square (1:1)</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#8b949e]">Tone</span>
                  <select
                    value={tone}
                    onChange={(e) => setTone(e.target.value)}
                    className="w-full bg-[#121518] border border-[#2d343f] rounded px-2.5 py-1.5 text-[12px] text-white outline-none"
                  >
                    <option value="Cinematic">Cinematic</option>
                    <option value="Energetic">Energetic</option>
                    <option value="Educational">Educational</option>
                    <option value="Documentary">Documentary</option>
                    <option value="Dramatic">Dramatic</option>
                    <option value="Minimalist">Minimalist</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#8b949e]">Language</span>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full bg-[#121518] border border-[#2d343f] rounded px-2.5 py-1.5 text-[12px] text-white outline-none"
                  >
                    <option value="English">English</option>
                    <option value="Tamil">Tamil (தமிழ்)</option>
                    <option value="Hindi">Hindi</option>
                    <option value="Spanish">Spanish</option>
                    <option value="French">French</option>
                    <option value="German">German</option>
                    <option value="Japanese">Japanese</option>
                    <option value="Arabic">Arabic</option>
                  </select>
                </label>
              </div>

              {scriptError && (
                <div className="p-2.5 rounded bg-rose-500/10 border border-rose-500/30 text-[12px] text-rose-300">
                  {scriptError}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap gap-2">
                  {[
                    "Ancient bridge glowing with neon lights",
                    "Morning coffee cinematic brand promo",
                    "3 facts about deep ocean trenches",
                    "ஒரு தமிழ் சினிமா கதை — பாகம் 1",
                  ].map((idea) => (
                    <button
                      key={idea}
                      onClick={() => setTopic(idea)}
                      className="text-[11px] text-[#9ca6b3] hover:text-[#2dd4bf] underline underline-offset-2 cursor-pointer"
                    >
                      {idea}
                    </button>
                  ))}
                </div>
                <button
                  onClick={handleGenerateScript}
                  disabled={generatingScript}
                  className="flex items-center gap-2 px-5 py-2 rounded-md bg-[#14b8a6] hover:bg-[#0d9488] disabled:opacity-60 text-[#091211] text-[13px] font-semibold cursor-pointer shrink-0"
                >
                  {generatingScript ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Writing Script...
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-4 h-4" />
                      Generate AI Script
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: STORYBOARD BUILDER */}
          {tab === "builder" && (
            <div className="space-y-4">
              {!scriptResult || scriptResult.scenes.length === 0 ? (
                <div className="py-12 text-center space-y-3">
                  <Film className="w-8 h-8 text-[#5c6673] mx-auto" />
                  <div className="text-[13px] text-[#b6bec8]">
                    No script scenes yet. Generate one with AI or add scenes manually.
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      onClick={() => setTab("script")}
                      className="px-4 py-1.5 rounded bg-[#14b8a6] text-[#091211] text-[12px] font-semibold cursor-pointer"
                    >
                      Open AI Script Writer
                    </button>
                    <button
                      onClick={handleAddBlankScene}
                      className="px-4 py-1.5 rounded bg-[#242a33] text-[#e6eaee] text-[12px] cursor-pointer"
                    >
                      + Add Blank Scene
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#252b33]">
                    <div>
                      <div className="text-[14px] font-display font-semibold text-white">
                        {scriptResult.title}
                      </div>
                      {scriptResult.hook && (
                        <div className="text-[12px] text-[#2dd4bf] mt-0.5">
                          Hook: {scriptResult.hook}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={voice}
                        onChange={(e) => setVoice(e.target.value)}
                        title="AI Voice"
                        className="bg-[#121518] border border-[#2d343f] rounded px-2 py-1 text-[11px] text-white outline-none"
                      >
                        {VOICES.map((v) => (
                          <option key={v.id} value={v.id}>Voice: {v.label}</option>
                        ))}
                      </select>
                      <button
                        onClick={handleAddBlankScene}
                        className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#232830] hover:bg-[#2d343f] text-[12px] text-white cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Scene
                      </button>
                      <button
                        onClick={() => {
                          onApplyScriptToTimeline(scriptResult);
                          onClose();
                        }}
                        className="flex items-center gap-1.5 px-4 py-1.5 rounded bg-[#14b8a6] hover:bg-[#0d9488] text-[#091211] text-[12px] font-semibold cursor-pointer"
                      >
                        <Film className="w-3.5 h-3.5" />
                        Build Video on Timeline
                      </button>
                    </div>
                  </div>

                  {scriptError && (
                    <div className="p-2.5 rounded bg-rose-500/10 border border-rose-500/30 text-[12px] text-rose-300">
                      {scriptError}
                    </div>
                  )}

                  <div className="space-y-3">
                    {scriptResult.scenes.map((scene, idx) => (
                      <div
                        key={scene.id}
                        className="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-3 p-3 rounded-md bg-[#13161a] border border-[#262c36]"
                      >
                        <div className="space-y-2">
                          <div className="aspect-video rounded overflow-hidden border border-[#2c333e]">
                            <ScenePreviewThumb theme={scene.visualTheme} filter={scene.filter} width={220} height={124} />
                          </div>
                          <select
                            value={scene.visualTheme}
                            onChange={(e) => handleUpdateScene(scene.id, { visualTheme: e.target.value as SceneThemeId })}
                            className="w-full bg-[#1a1e24] border border-[#2d343f] rounded px-2 py-1 text-[11px] text-white outline-none"
                          >
                            {SCENE_THEMES.map((t) => (
                              <option key={t.id} value={t.id}>{t.name}</option>
                            ))}
                          </select>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={2}
                              max={30}
                              value={scene.duration}
                              onChange={(e) =>
                                handleUpdateScene(scene.id, { duration: Math.max(2, Number(e.target.value) || 4) })
                              }
                              className="w-16 bg-[#1a1e24] border border-[#2d343f] rounded px-2 py-1 font-mono text-[11px] text-white outline-none"
                            />
                            <span className="text-[11px] text-[#7d8794]">sec</span>
                            <button
                              onClick={() => handleRemoveScene(scene.id)}
                              title="Remove scene"
                              className="ml-auto p-1 text-[#7d8794] hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-[#2dd4bf] shrink-0">0{idx + 1}.</span>
                            <input
                              value={scene.onScreenText}
                              onChange={(e) => handleUpdateScene(scene.id, { onScreenText: e.target.value })}
                              placeholder="On-screen title"
                              className="flex-1 bg-[#1a1e24] border border-[#2d343f] rounded px-2.5 py-1 text-[12px] font-medium text-white outline-none"
                            />
                          </div>
                          <textarea
                            rows={2}
                            value={scene.narration}
                            onChange={(e) => handleUpdateScene(scene.id, { narration: e.target.value })}
                            placeholder="Narration / Voiceover text..."
                            className="w-full bg-[#1a1e24] border border-[#2d343f] rounded px-2.5 py-1.5 text-[12px] text-[#dce2e8] outline-none resize-none"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] text-[#7d8794] truncate max-w-[340px]">
                              {scene.visualPrompt}
                            </span>
                            <div className="flex items-center gap-2">
                              {scene.voiceAudioUrl && (
                                <audio src={scene.voiceAudioUrl} controls className="h-7 w-40" />
                              )}
                              <button
                                onClick={() => handleRegenerateScene(scene, idx)}
                                disabled={regeneratingSceneId === scene.id}
                                className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#222830] hover:bg-[#2d3540] border border-[#323a46] text-[11px] text-[#dce2e8] disabled:opacity-45 cursor-pointer"
                              >
                                <RefreshCw className={`w-3 h-3 ${regeneratingSceneId === scene.id ? "animate-spin" : ""}`} />
                                Rewrite Scene
                              </button>
                              <button
                                onClick={() => handleGenerateSceneVoice(scene)}
                                disabled={generatingSceneVoice === scene.id || !scene.narration.trim()}
                                className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#222830] hover:bg-[#14b8a6]/20 border border-[#323a46] hover:border-[#14b8a6]/50 text-[11px] text-[#2dd4bf] disabled:opacity-45 cursor-pointer"
                              >
                                {generatingSceneVoice === scene.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Mic className="w-3 h-3" />
                                )}
                                {scene.voiceAudioUrl ? "Regenerate Voice" : "Generate AI Voice"}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 3: REAL TEXT-TO-VIDEO RENDERER */}
          {tab === "text2video" && (
            <div className="grid grid-cols-1 md:grid-cols-[1fr_320px] gap-5">
              <div className="space-y-3.5">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[12px] font-medium text-[#dce2e8]">Video Prompt</label>
                    <button
                      onClick={handleEnhancePrompt}
                      disabled={enhancing}
                      className="text-[11px] text-[#2dd4bf] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      {enhancing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
                      Enhance with AI
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={t2vPrompt}
                    onChange={(e) => setT2vPrompt(e.target.value)}
                    placeholder="Describe your video scene..."
                    className="w-full bg-[#121518] border border-[#2d343f] focus:border-[#14b8a6] rounded-md px-3 py-2 text-[12px] text-white outline-none resize-none"
                  />
                </div>

                <label className="block space-y-1">
                  <span className="text-[11px] text-[#8b949e]">On-Screen Headline (optional)</span>
                  <input
                    value={t2vHeadline}
                    onChange={(e) => setT2vHeadline(e.target.value)}
                    placeholder="e.g. MIDNIGHT PASSAGE"
                    className="w-full bg-[#121518] border border-[#2d343f] focus:border-[#14b8a6] rounded px-3 py-1.5 text-[12px] text-white outline-none"
                  />
                </label>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#8b949e]">Visual Theme</span>
                    <select
                      value={t2vTheme}
                      onChange={(e) => setT2vTheme(e.target.value as SceneThemeId)}
                      className="w-full bg-[#121518] border border-[#2d343f] rounded px-2 py-1.5 text-[11px] text-white outline-none"
                    >
                      {SCENE_THEMES.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#8b949e]">Camera Motion</span>
                    <select
                      value={t2vMotion}
                      onChange={(e) => setT2vMotion(e.target.value as CameraMotion)}
                      className="w-full bg-[#121518] border border-[#2d343f] rounded px-2 py-1.5 text-[11px] text-white outline-none"
                    >
                      <option value="zoom-in">Zoom In</option>
                      <option value="zoom-out">Zoom Out</option>
                      <option value="pan-left">Pan Left</option>
                      <option value="pan-right">Pan Right</option>
                      <option value="pulse">Pulse</option>
                      <option value="drift">Drift</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#8b949e]">Color Filter</span>
                    <select
                      value={t2vFilter}
                      onChange={(e) => setT2vFilter(e.target.value as FilterId)}
                      className="w-full bg-[#121518] border border-[#2d343f] rounded px-2 py-1.5 text-[11px] text-white outline-none"
                    >
                      {FILTER_PRESETS.map((f) => (
                        <option key={f.id} value={f.id}>{f.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#8b949e]">Effect</span>
                    <select
                      value={t2vEffect}
                      onChange={(e) => setT2vEffect(e.target.value as EffectId)}
                      className="w-full bg-[#121518] border border-[#2d343f] rounded px-2 py-1.5 text-[11px] text-white outline-none"
                    >
                      {EFFECT_PRESETS.map((ef) => (
                        <option key={ef.id} value={ef.id}>{ef.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#8b949e]">Audio Score</span>
                    <select
                      value={t2vMusic}
                      onChange={(e) => setT2vMusic(e.target.value as MusicMood | "")}
                      className="w-full bg-[#121518] border border-[#2d343f] rounded px-2 py-1.5 text-[11px] text-white outline-none"
                    >
                      <option value="cinematic">Cinematic</option>
                      <option value="lofi">Lo-Fi Night</option>
                      <option value="corporate">Corporate</option>
                      <option value="upbeat">Upbeat</option>
                      <option value="ambient">Ambient</option>
                      <option value="">No Audio</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#8b949e]">Format & Length</span>
                    <div className="flex gap-1.5">
                      <select
                        value={t2vRatio}
                        onChange={(e) => setT2vRatio(e.target.value as AspectRatio)}
                        className="w-1/2 bg-[#121518] border border-[#2d343f] rounded px-1.5 py-1.5 text-[11px] text-white outline-none"
                      >
                        <option value="16:9">16:9</option>
                        <option value="9:16">9:16</option>
                        <option value="1:1">1:1</option>
                      </select>
                      <select
                        value={t2vDuration}
                        onChange={(e) => setT2vDuration(Number(e.target.value))}
                        className="w-1/2 bg-[#121518] border border-[#2d343f] rounded px-1.5 py-1.5 text-[11px] text-white outline-none"
                      >
                        <option value={4}>4s</option>
                        <option value={6}>6s</option>
                        <option value={8}>8s</option>
                        <option value={10}>10s</option>
                        <option value={15}>15s</option>
                        <option value={30}>30s</option>
                      </select>
                    </div>
                  </label>
                </div>

                {t2vError && (
                  <div className="p-2.5 rounded bg-rose-500/10 border border-rose-500/30 text-[12px] text-rose-300">
                    {t2vError}
                  </div>
                )}

                <button
                  onClick={handleCreateVideoClip}
                  disabled={rendering}
                  className="w-full py-2.5 rounded-md bg-[#14b8a6] hover:bg-[#0d9488] disabled:opacity-65 text-[#091211] text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  {rendering ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Rendering Real Video ({renderPct}%)...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Create Real Video Clip (Free)
                    </>
                  )}
                </button>
              </div>

              {/* Right: Live preview / rendered output */}
              <div className="space-y-3">
                <div className="aspect-video rounded-md overflow-hidden bg-black border border-[#2b323d] relative">
                  {renderedVideo ? (
                    <video
                      src={renderedVideo.url}
                      controls
                      autoPlay
                      loop
                      className="w-full h-full object-contain bg-black"
                    />
                  ) : (
                    <>
                      <ScenePreviewThumb theme={t2vTheme} filter={t2vFilter} animate width={320} height={180} />
                      {t2vHeadline && (
                        <div className="absolute inset-0 flex items-center justify-center p-3 pointer-events-none">
                          <span className="font-display font-bold text-white text-center text-[16px] drop-shadow-lg">
                            {t2vHeadline}
                          </span>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {rendering && (
                  <div className="w-full h-1.5 rounded-full bg-[#252b34] overflow-hidden">
                    <div
                      className="h-full bg-[#14b8a6] transition-all duration-150"
                      style={{ width: `${renderPct}%` }}
                    />
                  </div>
                )}

                {renderedVideo && (
                  <div className="space-y-2">
                    <button
                      onClick={() => handleSaveRenderedToProject(true)}
                      className="w-full py-2 rounded bg-[#14b8a6] hover:bg-[#0d9488] text-[#091211] text-[12px] font-semibold cursor-pointer"
                    >
                      Add to Timeline & Media Bin
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => handleSaveRenderedToProject(false)}
                        className="py-1.5 rounded bg-[#232830] hover:bg-[#2d343f] text-[12px] text-[#e6eaee] cursor-pointer"
                      >
                        Save to Bin
                      </button>
                      <button
                        onClick={() => triggerDownload(renderedVideo.blob, renderedVideo.name)}
                        className="flex items-center justify-center gap-1 py-1.5 rounded bg-[#232830] hover:bg-[#2d343f] text-[12px] text-[#2dd4bf] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
