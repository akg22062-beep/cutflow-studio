import { useMemo, useState } from "react";
import { Download, Loader2, Mic, Plus, Sparkles, X } from "lucide-react";
import { MediaAsset, generateFakeWaveform, generateId } from "../types/editor";
import { triggerDownload } from "../lib/videoExporter";
import { STANDARD_VOICES, TAMIL_VOICES, VoicePreset } from "../lib/voicePresets";

interface VoiceoverModalProps {
  onClose: () => void;
  onAddAudioAsset: (asset: MediaAsset, addToTimeline: boolean) => void;
  onNotify: (msg: string) => void;
}

type VoiceTab = "tamil" | "standard";
type GenderFilter = "all" | "Female" | "Male";

export function VoiceoverModal({ onClose, onAddAudioAsset, onNotify }: VoiceoverModalProps) {
  const [voiceTab, setVoiceTab] = useState<VoiceTab>("tamil");
  const [genderFilter, setGenderFilter] = useState<GenderFilter>("all");
  const [selectedPreset, setSelectedPreset] = useState<VoicePreset>(TAMIL_VOICES[0]);
  const [text, setText] = useState("");
  const [style, setStyle] = useState(TAMIL_VOICES[0].role);
  const [language, setLanguage] = useState("ta-IN");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ url: string; blob: Blob; duration: number; name: string } | null>(null);
  const [dubbingMode, setDubbingMode] = useState(false);
  const [dubbingPace, setDubbingPace] = useState(0.92);
  const [previewing, setPreviewing] = useState(false);

  const visibleVoices = useMemo(() => {
    const source = voiceTab === "tamil" ? TAMIL_VOICES : STANDARD_VOICES;
    if (genderFilter === "all") return source;
    return source.filter((v) => v.gender === genderFilter);
  }, [voiceTab, genderFilter]);

  const handleSelectTab = (next: VoiceTab) => {
    setVoiceTab(next);
    setGenderFilter("all");
    if (next === "tamil") {
      const nextPreset = TAMIL_VOICES[0];
      setSelectedPreset(nextPreset);
      setLanguage("ta-IN");
      setStyle(nextPreset.role);
    } else {
      const nextPreset = STANDARD_VOICES[0];
      setSelectedPreset(nextPreset);
      setLanguage("en-US");
      setStyle(nextPreset.stylePrompt);
    }
  };

  const handleSelectPreset = (preset: VoicePreset) => {
    setSelectedPreset(preset);
    if (voiceTab === "tamil") {
      setLanguage("ta-IN");
      setStyle(preset.role);
    } else {
      setStyle(preset.stylePrompt);
    }
  };

  const handleLanguageChange = (nextLang: string) => {
    setLanguage(nextLang);
    if (nextLang === "ta-IN" && voiceTab !== "tamil") {
      setVoiceTab("tamil");
      setSelectedPreset(TAMIL_VOICES[0]);
      setStyle(TAMIL_VOICES[0].role);
    }
  };

  const handleInsertSample = () => {
    const sample =
      selectedPreset.sampleText ||
      TAMIL_VOICES[0].sampleText ||
      "வணக்கம்! இன்று நாம் ஒரு அற்புதமான புதிய பயணத்தைத் தொடங்கப் போகிறோம்.";
    setText(sample);
    setError("");
  };

  const splitForLongDub = (source: string): string[] => {
    const sentences = source.match(/[^.!?\n]+[.!?\n]*|[^.!?\n]+$/g) || [source];
    const chunks: string[] = [];
    let current = "";
    sentences.forEach((sentence) => {
      const next = `${current}${sentence}`.trim();
      if (next.length > 260 && current) {
        chunks.push(current.trim());
        current = sentence.trim();
      } else {
        current = next;
      }
    });
    if (current.trim()) chunks.push(current.trim());
    return chunks;
  };

  const estimatedSeconds = Math.max(
    1,
    Math.round((text.trim().split(/\s+/).filter(Boolean).length / (dubbingPace * 2.2)) * 60)
  );

  const stopBrowserPreview = () => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setPreviewing(false);
  };

  const startBrowserPreview = () => {
    if (!text.trim()) {
      setError("Enter Tamil dubbing script first.");
      return;
    }
    if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
      setError("Browser speech preview is not supported here.");
      return;
    }
    stopBrowserPreview();
    const chunks = splitForLongDub(text);
    const voices = window.speechSynthesis.getVoices();
    const tamilVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith("ta")) ||
      voices.find((v) => v.lang.toLowerCase().startsWith("en"));
    let index = 0;
    setPreviewing(true);
    const speakNext = () => {
      if (index >= chunks.length) {
        setPreviewing(false);
        onNotify("Tamil dubbing preview completed");
        return;
      }
      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      utterance.lang = "ta-IN";
      utterance.rate = dubbingPace;
      if (tamilVoice) utterance.voice = tamilVoice;
      utterance.onend = () => {
        index += 1;
        speakNext();
      };
      utterance.onerror = () => {
        setPreviewing(false);
        setError("Browser speech preview stopped unexpectedly.");
      };
      window.speechSynthesis.speak(utterance);
    };
    speakNext();
  };

  const handleGenerate = async () => {
    if (!text.trim()) {
      setError(
        voiceTab === "tamil"
          ? "Enter Tamil narration script or click Sample Script."
          : "Enter narration text first."
      );
      return;
    }
    if (text.length > 100000) {
      setError("For reliable dubbing, split very long scripts into 100,000-character sections.");
      return;
    }
    if (window.location.hostname.endsWith("github.io")) {
      startBrowserPreview();
      return;
    }
    setLoading(true);
    setError("");
    try {
      const resp = await fetch("/api/ai/voiceover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          voice: selectedPreset.id,
          style:
            voiceTab === "tamil"
              ? `${selectedPreset.stylePrompt} ${style && style !== selectedPreset.role ? style : ""}`.trim()
              : style,
          language,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Voiceover generation failed.");

      const bin = atob(data.audioBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: data.mimeType || "audio/wav" });
      const url = URL.createObjectURL(blob);

      const dur = await new Promise<number>((resolve) => {
        const a = new Audio(url);
        a.onloadedmetadata = () =>
          resolve(
            Number.isFinite(a.duration) && a.duration > 0
              ? a.duration
              : Math.max(2, text.split(/\s+/).length / 2.3)
          );
        a.onerror = () => resolve(Math.max(2, text.split(/\s+/).length / 2.3));
      });

      const slug = selectedPreset.name.toLowerCase().replace(/[^a-z0-9]+/g, "_");
      setResult({
        url,
        blob,
        duration: Math.max(1, Math.round(dur * 10) / 10),
        name: `voice_${voiceTab === "tamil" ? "ta_" : ""}${slug}_${Date.now().toString().slice(-4)}.wav`,
      });
      onNotify(
        voiceTab === "tamil"
          ? `Tamil voiceover ready (${selectedPreset.name})!`
          : "AI voiceover ready!"
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate voiceover.");
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = () => {
    if (!result) return;
    const asset: MediaAsset = {
      id: generateId("vo"),
      name: result.name,
      type: "audio",
      folder: "ai-generated",
      duration: result.duration,
      url: result.url,
      mimeType: "audio/wav",
      sizeBytes: result.blob.size,
      waveform: generateFakeWaveform(Math.floor(result.duration * 13), 52),
      createdAt: Date.now(),
    };
    onAddAudioAsset(asset, true);
    onNotify("Voiceover added to Audio track");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-[#181b20] border border-[#2f3640] rounded-lg shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#262b33] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Mic className="w-4 h-4 text-[#2dd4bf]" />
            <h2 className="font-display font-semibold text-[14px] text-white">
              AI Voiceover Generator
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-[#8b949e] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5 overflow-y-auto nle-scroll">
          {/* Narration Script */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#9ca6b3]">
                {voiceTab === "tamil" ? "Narration Script (தமிழ்)" : "Narration Script"}
              </span>
              {voiceTab === "tamil" && (
                <button
                  onClick={handleInsertSample}
                  className="flex items-center gap-1 text-[10px] text-[#2dd4bf] hover:text-[#5eead4] cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" /> Insert Sample ({selectedPreset.name})
                </button>
              )}
            </div>
            <textarea
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={100000}
              placeholder={
                voiceTab === "tamil"
                  ? "தமிழில் உரை எழுதுங்கள் அல்லது ஒட்டவும் (Type or paste Tamil script)..."
                  : "Type or paste what the narrator should say..."
              }
              className="w-full bg-[#121518] border border-[#2d343f] focus:border-[#14b8a6] rounded px-3 py-2 text-[12px] text-white outline-none resize-none"
            />
            <div className="flex items-center justify-between text-[10px] text-[#7d8794]">
              <span>{text.length.toLocaleString()} / 100,000 characters</span>
              {dubbingMode && <span>Estimated dubbing: {(estimatedSeconds / 60).toFixed(1)} min · {splitForLongDub(text).length} sections</span>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr] gap-2 p-2 rounded border border-[#29313b] bg-[#121518]">
            <button
              type="button"
              onClick={() => {
                setDubbingMode((current) => !current);
                if (voiceTab !== "tamil") handleSelectTab("tamil");
              }}
              className={`px-3 py-2 rounded border text-[11px] font-semibold cursor-pointer ${
                dubbingMode
                  ? "bg-[#14b8a6]/15 border-[#14b8a6] text-[#2dd4bf]"
                  : "border-[#303944] text-[#bdc6d1] hover:border-[#14b8a6]/60"
              }`}
            >
              Tamil Movie Dubbing
            </button>
            <label className="flex items-center gap-2 px-2 text-[10px] text-[#9ca6b3]">
              Pace
              <input
                type="range"
                min="0.68"
                max="1.20"
                step="0.02"
                value={dubbingPace}
                onChange={(e) => setDubbingPace(Number(e.target.value))}
                className="flex-1 accent-[#14b8a6]"
              />
              <span className="font-mono text-[#2dd4bf]">{dubbingPace.toFixed(2)}x</span>
            </label>
            {dubbingMode && (
              <button
                type="button"
                onClick={previewing ? stopBrowserPreview : startBrowserPreview}
                className="px-2 py-1.5 rounded border border-[#14b8a6]/50 text-[#2dd4bf] hover:bg-[#14b8a6]/10 text-[10px] font-semibold cursor-pointer"
              >
                {previewing ? "Stop Preview" : "Preview Tamil"}
              </button>
            )}
          </div>

          {/* Voice Library Tabs + Gender Filter */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex p-0.5 rounded bg-[#0e1115] border border-[#262d38]">
                <button
                  onClick={() => handleSelectTab("tamil")}
                  className={`px-3 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    voiceTab === "tamil"
                      ? "bg-[#14b8a6] text-[#091211]"
                      : "text-[#9ca6b3] hover:text-white"
                  }`}
                >
                  Tamil Voices (10)
                </button>
                <button
                  onClick={() => handleSelectTab("standard")}
                  className={`px-3 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    voiceTab === "standard"
                      ? "bg-[#14b8a6] text-[#091211]"
                      : "text-[#9ca6b3] hover:text-white"
                  }`}
                >
                  Standard (5)
                </button>
              </div>

              <div className="flex items-center gap-1 text-[10px]">
                {(["all", "Female", "Male"] as GenderFilter[]).map((g) => (
                  <button
                    key={g}
                    onClick={() => setGenderFilter(g)}
                    className={`px-2 py-0.5 rounded border cursor-pointer transition-colors ${
                      genderFilter === g
                        ? "bg-[#252d38] border-[#14b8a6]/60 text-[#2dd4bf]"
                        : "bg-[#121518] border-[#262d38] text-[#8b949e] hover:text-white"
                    }`}
                  >
                    {g === "all" ? "All" : g}
                  </button>
                ))}
              </div>
            </div>

            {/* Voice Selection Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto nle-scroll pr-0.5">
              {visibleVoices.map((preset) => {
                const isSelected = selectedPreset.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={`text-left px-2.5 py-2 rounded border transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[#14b8a6]/15 border-[#14b8a6] text-white"
                        : "bg-[#121518] border-[#262d38] text-[#cfd6df] hover:border-[#3c4657]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[12px] font-semibold truncate">
                          {preset.name}
                        </span>
                        {preset.nativeName && (
                          <span className="text-[11px] text-[#2dd4bf] shrink-0">
                            {preset.nativeName}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-[#7d8794] shrink-0">
                        {preset.gender === "Female" ? "F" : "M"} · {preset.baseVoice}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-[10px]">
                      <span className="text-[#f59e0b] font-medium shrink-0">
                        {preset.role}
                      </span>
                      <span className="text-[#8b949e] truncate">
                        {preset.description}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Language & Delivery Style */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] text-[#8b949e]">Language</span>
              <select
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value)}
                className="w-full bg-[#121518] border border-[#2d343f] rounded px-2.5 py-1.5 text-[12px] text-white outline-none cursor-pointer"
              >
                <option value="ta-IN">Tamil (தமிழ் — ta-IN)</option>
                <option value="en-US">English (US)</option>
                <option value="en-GB">English (UK)</option>
                <option value="hi-IN">Hindi</option>
                <option value="es-ES">Spanish</option>
                <option value="fr-FR">French</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-[#8b949e]">Delivery Style</span>
              <input
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                placeholder="e.g., Emotional, excited, slow & calm"
                className="w-full bg-[#121518] border border-[#2d343f] rounded px-2.5 py-1.5 text-[12px] text-white outline-none"
              />
            </label>
          </div>

          {error && (
            <div className="p-2 rounded bg-rose-500/10 border border-rose-500/30 text-[12px] text-rose-300">
              {error}
            </div>
          )}

          {result && (
            <div className="p-3 rounded bg-[#121518] border border-[#2a313c] space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#9ca6b3]">
                <span className="truncate font-mono">{result.name}</span>
                <span className="font-mono tabular-nums text-[#2dd4bf] shrink-0">
                  {result.duration.toFixed(1)}s
                </span>
              </div>
              <audio src={result.url} controls className="w-full h-8" />
              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={() => triggerDownload(result.blob, result.name)}
                  className="flex items-center gap-1 text-[11px] text-[#9ca6b3] hover:text-white cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Download WAV
                </button>
                <button
                  onClick={handleAdd}
                  className="flex items-center gap-1 px-3 py-1 rounded bg-[#14b8a6] hover:bg-[#0d9488] text-[#091211] text-[12px] font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add to Timeline
                </button>
              </div>
            </div>
          )}

          {dubbingMode && (
            <button
              type="button"
              onClick={previewing ? stopBrowserPreview : startBrowserPreview}
              className="w-full py-2 rounded border border-[#14b8a6]/50 text-[#2dd4bf] hover:bg-[#14b8a6]/10 text-[12px] font-semibold cursor-pointer"
            >
              {previewing ? "Stop Tamil Dubbing Preview" : "Preview Tamil Dubbing"}
            </button>
          )}

          <button
            onClick={handleGenerate}
            disabled={loading}
            className="w-full py-2.5 rounded bg-[#14b8a6] hover:bg-[#0d9488] disabled:opacity-60 text-[#091211] text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />}
            {loading
              ? `Generating ${selectedPreset.name}...`
              : `Generate with ${selectedPreset.name}${selectedPreset.nativeName ? ` (${selectedPreset.nativeName})` : ""}`}
          </button>
        </div>
      </div>
    </div>
  );
}
