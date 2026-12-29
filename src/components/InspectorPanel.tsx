import {
  Plus,
  RotateCcw,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import {
  CameraMotion,
  EffectId,
  FilterId,
  LutPresetId,
  MediaAsset,
  ProjectSettings,
  SceneThemeId,
  TimelineClip,
  TitleAnimation,
  TransitionId,
  formatTimecode,
} from "../types/editor";
import { EFFECT_PRESETS, FILTER_PRESETS, SCENE_THEMES, TRANSITION_PRESETS } from "../data/presets";
import { KeyframeEditor } from "./KeyframeEditor";
import { LutPanel } from "./LutPanel";
import { SpeedRampEditor } from "./SpeedRampEditor";
import { AudioMasteringPanel } from "./AudioMasteringPanel";

export type InspectorTab = "project" | "media" | "clip";

interface InspectorPanelProps {
  activeTab: InspectorTab;
  onTabChange: (t: InspectorTab) => void;
  settings: ProjectSettings;
  onUpdateSettings: (patch: Partial<ProjectSettings>) => void;
  totalDuration: number;
  selectedAsset: MediaAsset | null;
  onAddAssetToTimeline: (asset: MediaAsset) => void;
  selectedClip: TimelineClip | null;
  currentTime: number;
  onSeek: (t: number) => void;
  onUpdateClip: (id: string, patch: Partial<TimelineClip>) => void;
  onApplyLutToAll?: (lut: LutPresetId, intensity: number) => void;
  onApplyTransitionToAll?: (tr: TransitionId, duration: number) => void;
  onReframeVertical?: () => void;
  onCloseDrawer?: () => void;
  onDeleteClip: (id: string) => void;
}

export function InspectorPanel({
  activeTab,
  onTabChange,
  settings,
  onUpdateSettings,
  totalDuration,
  selectedAsset,
  onAddAssetToTimeline,
  selectedClip,
  currentTime,
  onSeek,
  onUpdateClip,
  onApplyLutToAll,
  onApplyTransitionToAll,
  onReframeVertical,
  onCloseDrawer,
  onDeleteClip,
}: InspectorPanelProps) {
  const rowClass = "flex items-center justify-between gap-3 py-1.5 border-b border-[#22272f] text-[12px]";
  const labelClass = "text-[#8b949e] shrink-0";
  const valClass = "text-[#e6eaee] font-medium truncate text-right tabular-nums";

  const resetTransform = () => {
    if (!selectedClip) return;
    onUpdateClip(selectedClip.id, {
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      rotation: 0,
      opacity: 1,
      brightness: 100,
      contrast: 100,
      saturation: 100,
      keyframes: [],
      lut: "none",
      lutIntensity: 100,
      speedRamp: [],
      speed: 1,
      audioEq: undefined,
      audioCompressor: undefined,
    });
  };

  return (
    <aside className="flex flex-col h-full bg-[#191c20] min-w-0 overflow-hidden">
      {/* Header Tabs */}
      <div className="h-9 px-3 border-b border-[#232830] flex items-center gap-4 shrink-0 overflow-x-auto nle-scroll">
        <button
          onClick={() => onTabChange("project")}
          className={`text-[12px] font-medium h-9 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === "project"
              ? "text-[#2dd4bf] border-[#14b8a6]"
              : "text-[#8b949e] border-transparent hover:text-[#e6eaee]"
          }`}
        >
          Project Info
        </button>
        <button
          onClick={() => onTabChange("media")}
          className={`text-[12px] font-medium h-9 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === "media"
              ? "text-[#2dd4bf] border-[#14b8a6]"
              : "text-[#8b949e] border-transparent hover:text-[#e6eaee]"
          }`}
        >
          Media Info
        </button>
        {selectedClip && (
          <button
            onClick={() => onTabChange("clip")}
            className={`text-[12px] font-medium h-9 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "clip"
                ? "text-[#2dd4bf] border-[#14b8a6]"
                : "text-[#8b949e] border-transparent hover:text-[#e6eaee]"
            }`}
          >
            Clip Edit
          </button>
        )}
        {onCloseDrawer && (
          <button
            onClick={onCloseDrawer}
            aria-label="Close Inspector"
            className="ml-auto p-1 rounded text-[#8b949e] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-3.5 py-2.5 nle-scroll">
        {/* PROJECT INFO */}
        {activeTab === "project" && (
          <div className="space-y-1">
            <div className={rowClass}>
              <span className={labelClass}>Project Name</span>
              <span className={valClass}>{settings.name}</span>
            </div>
            <div className={rowClass}>
              <span className={labelClass}>Resolution</span>
              <select
                value={settings.resolution}
                onChange={(e) => {
                  const res = e.target.value as ProjectSettings["resolution"];
                  const ratio =
                    res === "1080x1920"
                      ? "9:16"
                      : res === "1080x1080"
                      ? "1:1"
                      : res === "1080x1350"
                      ? "4:5"
                      : "16:9";
                  onUpdateSettings({ resolution: res, aspectRatio: ratio });
                }}
                className="bg-[#13161a] border border-[#2c333e] rounded px-2 py-0.5 text-[11px] font-mono text-[#e6eaee] outline-none cursor-pointer"
              >
                <option value="1920x1080">1920 × 1080</option>
                <option value="1280x720">1280 × 720</option>
                <option value="1080x1920">1080 × 1920</option>
                <option value="1080x1080">1080 × 1080</option>
                <option value="1080x1350">1080 × 1350</option>
              </select>
            </div>
            <div className={rowClass}>
              <span className={labelClass}>Frame Rate</span>
              <select
                value={settings.fps}
                onChange={(e) => onUpdateSettings({ fps: Number(e.target.value) as ProjectSettings["fps"] })}
                className="bg-[#13161a] border border-[#2c333e] rounded px-2 py-0.5 text-[11px] font-mono text-[#e6eaee] outline-none cursor-pointer"
              >
                <option value={24}>24fps</option>
                <option value={25}>25fps</option>
                <option value={30}>30fps</option>
                <option value={60}>60fps</option>
              </select>
            </div>
            <div className={rowClass}>
              <span className={labelClass}>Color Space</span>
              <span className={valClass}>{settings.colorSpace}</span>
            </div>
            <div className={rowClass}>
              <span className={labelClass}>Sample Rate</span>
              <span className={`${valClass} font-mono`}>{settings.sampleRate}Hz</span>
            </div>
            <div className={rowClass}>
              <span className={labelClass}>Duration</span>
              <span className={`${valClass} font-mono text-[#2dd4bf]`}>
                {formatTimecode(totalDuration, true, settings.fps)}
              </span>
            </div>
            {onReframeVertical && (
              <button
                type="button"
                onClick={onReframeVertical}
                className="mt-3 w-full flex items-center justify-center gap-1.5 py-2 rounded bg-[#20262e] hover:bg-[#14b8a6]/20 border border-[#2f3640] hover:border-[#14b8a6]/50 text-[12px] font-medium text-[#2dd4bf] cursor-pointer transition-colors"
              >
                <Smartphone className="w-3.5 h-3.5" />
                Reframe to 9:16 Reels / Shorts
              </button>
            )}
          </div>
        )}

        {/* MEDIA INFO */}
        {activeTab === "media" && (
          <>
            {!selectedAsset ? (
              <div className="py-10 text-center text-[12px] text-[#7d8794]">
                Select any item in the Media Bin to inspect its details.
              </div>
            ) : (
              <div className="space-y-1">
                <div className={rowClass}>
                  <span className={labelClass}>File Name</span>
                  <span className={valClass} title={selectedAsset.name}>{selectedAsset.name}</span>
                </div>
                <div className={rowClass}>
                  <span className={labelClass}>Media Type</span>
                  <span className={`${valClass} capitalize`}>{selectedAsset.type}</span>
                </div>
                <div className={rowClass}>
                  <span className={labelClass}>Duration</span>
                  <span className={`${valClass} font-mono`}>{formatTimecode(selectedAsset.duration, true, settings.fps)}</span>
                </div>
                {selectedAsset.sizeBytes && (
                  <div className={rowClass}>
                    <span className={labelClass}>File Size</span>
                    <span className={`${valClass} font-mono`}>
                      {(selectedAsset.sizeBytes / (1024 * 1024)).toFixed(2)} MB
                    </span>
                  </div>
                )}
                {selectedAsset.prompt && (
                  <div className="pt-2">
                    <div className="text-[11px] text-[#8b949e] mb-1">Scene Prompt</div>
                    <p className="text-[12px] text-[#cbd5e1] bg-[#13161a] border border-[#242a33] rounded p-2 leading-relaxed">
                      {selectedAsset.prompt}
                    </p>
                  </div>
                )}
                <button
                  onClick={() => onAddAssetToTimeline(selectedAsset)}
                  className="mt-4 w-full flex items-center justify-center gap-1.5 py-2 rounded bg-[#14b8a6] hover:bg-[#0d9488] text-[#091211] text-[12px] font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add to Timeline
                </button>
              </div>
            )}
          </>
        )}

        {/* CLIP EDITOR */}
        {activeTab === "clip" && selectedClip && (
          <div className="space-y-3 text-[12px]">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#242a33]">
              <input
                value={selectedClip.name}
                onChange={(e) => onUpdateClip(selectedClip.id, { name: e.target.value })}
                className="flex-1 bg-[#13161a] border border-[#2c333e] focus:border-[#14b8a6] rounded px-2 py-1 text-[12px] text-white outline-none min-w-0"
              />
              <button
                onClick={resetTransform}
                title="Reset adjustments"
                className="p-1.5 rounded bg-[#222830] hover:bg-[#2c333e] text-[#cbd5e1] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onDeleteClip(selectedClip.id)}
                title="Delete clip"
                className="p-1.5 rounded bg-[#222830] hover:bg-rose-600 text-[#cbd5e1] hover:text-white cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Timing */}
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-[#8b949e]">Start (s)</span>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={Number(selectedClip.start.toFixed(2))}
                  onChange={(e) => onUpdateClip(selectedClip.id, { start: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-full bg-[#13161a] border border-[#2c333e] rounded px-2 py-1 font-mono text-[11px] text-white outline-none"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#8b949e]">Duration (s)</span>
                <input
                  type="number"
                  min={0.3}
                  step={0.1}
                  value={Number(selectedClip.duration.toFixed(2))}
                  onChange={(e) => onUpdateClip(selectedClip.id, { duration: Math.max(0.3, Number(e.target.value) || 1) })}
                  className="w-full bg-[#13161a] border border-[#2c333e] rounded px-2 py-1 font-mono text-[11px] text-white outline-none"
                />
              </label>
            </div>

            {/* Title / Caption controls */}
            {selectedClip.kind === "title" && !selectedClip.stickerId && (
              <div className="space-y-2.5 pt-2 border-t border-[#242a33]">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#8b949e]">Headline Text</span>
                  <input
                    value={selectedClip.titleText || ""}
                    onChange={(e) => onUpdateClip(selectedClip.id, { titleText: e.target.value })}
                    className="w-full bg-[#13161a] border border-[#2c333e] rounded px-2 py-1 text-[12px] text-white outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#8b949e]">Subtitle</span>
                  <input
                    value={selectedClip.subtitleText || ""}
                    onChange={(e) => onUpdateClip(selectedClip.id, { subtitleText: e.target.value })}
                    className="w-full bg-[#13161a] border border-[#2c333e] rounded px-2 py-1 text-[12px] text-white outline-none"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#8b949e]">Animation</span>
                    <select
                      value={selectedClip.titleAnimation || "fade"}
                      onChange={(e) => onUpdateClip(selectedClip.id, { titleAnimation: e.target.value as TitleAnimation })}
                      className="w-full bg-[#13161a] border border-[#2c333e] rounded px-2 py-1 text-[11px] text-white outline-none"
                    >
                      <option value="fade">Fade</option>
                      <option value="slide-up">Slide Up</option>
                      <option value="typewriter">Typewriter</option>
                      <option value="pop">Pop In</option>
                      <option value="karaoke">Karaoke (Word Highlight)</option>
                      <option value="none">None</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#8b949e]">Text Color</span>
                    <input
                      type="color"
                      value={selectedClip.titleColor || "#ffffff"}
                      onChange={(e) => onUpdateClip(selectedClip.id, { titleColor: e.target.value })}
                      className="w-full h-7 bg-[#13161a] border border-[#2c333e] rounded cursor-pointer"
                    />
                  </label>
                </div>
                <SliderField
                  label="Font Size"
                  value={selectedClip.fontSize || 48}
                  min={18}
                  max={96}
                  unit="px"
                  onChange={(v) => onUpdateClip(selectedClip.id, { fontSize: v })}
                />
                <SliderField
                  label="Horizontal Position"
                  value={Math.round(selectedClip.posX ?? 50)}
                  min={5}
                  max={95}
                  unit="%"
                  onChange={(v) => onUpdateClip(selectedClip.id, { posX: v })}
                />
                <SliderField
                  label="Vertical Position"
                  value={Math.round(selectedClip.posY ?? 50)}
                  min={8}
                  max={94}
                  unit="%"
                  onChange={(v) => onUpdateClip(selectedClip.id, { posY: v })}
                />
              </div>
            )}

            {/* Video / Scene controls */}
            {selectedClip.kind === "video" && (
              <div className="space-y-2.5 pt-2 border-t border-[#242a33]">
                {selectedClip.mediaType === "scene" && (
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#8b949e]">Scene Backdrop</span>
                    <select
                      value={selectedClip.sceneTheme || "castle-trails"}
                      onChange={(e) => onUpdateClip(selectedClip.id, { sceneTheme: e.target.value as SceneThemeId })}
                      className="w-full bg-[#13161a] border border-[#2c333e] rounded px-2 py-1 text-[11px] text-white outline-none"
                    >
                      {SCENE_THEMES.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </label>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#8b949e]">Motion</span>
                    <select
                      value={selectedClip.cameraMotion || "zoom-in"}
                      onChange={(e) => onUpdateClip(selectedClip.id, { cameraMotion: e.target.value as CameraMotion })}
                      className="w-full bg-[#13161a] border border-[#2c333e] rounded px-2 py-1 text-[11px] text-white outline-none"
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
                    <span className="text-[11px] text-[#8b949e]">Transition In</span>
                    <select
                      value={selectedClip.transitionIn}
                      onChange={(e) => {
                        const nextTr = e.target.value as TransitionId;
                        const preset = TRANSITION_PRESETS.find((t) => t.id === nextTr);
                        onUpdateClip(selectedClip.id, {
                          transitionIn: nextTr,
                          transitionDuration:
                            nextTr === "none"
                              ? 0
                              : selectedClip.transitionDuration > 0
                              ? selectedClip.transitionDuration
                              : preset?.defaultDuration || 0.55,
                        });
                      }}
                      className="w-full bg-[#13161a] border border-[#2c333e] rounded px-2 py-1 text-[11px] text-white outline-none"
                    >
                      <optgroup label="Fade & Flash">
                        {TRANSITION_PRESETS.filter((t) => t.category === "fade").map((t) => (
                          <option key={t.id} value={t.id}>{t.name}</option>
                        ))}
                      </optgroup>
                      <optgroup label="Slide">
                        {TRANSITION_PRESETS.filter((t) => t.category === "slide").map((t) => (
                          <option key={t.id} value={t.id}>{t.name}</option>
                        ))}
                      </optgroup>
                      <optgroup label="Wipe">
                        {TRANSITION_PRESETS.filter((t) => t.category === "wipe").map((t) => (
                          <option key={t.id} value={t.id}>{t.name}</option>
                        ))}
                      </optgroup>
                      <optgroup label="Zoom">
                        {TRANSITION_PRESETS.filter((t) => t.category === "zoom").map((t) => (
                          <option key={t.id} value={t.id}>{t.name}</option>
                        ))}
                      </optgroup>
                      <option value="none">Hard Cut</option>
                    </select>
                  </label>
                </div>

                {selectedClip.transitionIn !== "none" && (
                  <div className="rounded bg-[#121519] border border-[#262d37] px-2.5 py-2 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-[#8b949e]">Transition Duration</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums text-[#2dd4bf]">
                          {(selectedClip.transitionDuration || 0.55).toFixed(2)}s
                        </span>
                        {onApplyTransitionToAll && (
                          <button
                            type="button"
                            onClick={() =>
                              onApplyTransitionToAll(
                                selectedClip.transitionIn,
                                selectedClip.transitionDuration || 0.55
                              )
                            }
                            className="text-[10px] text-[#9ca6b3] hover:text-[#2dd4bf] underline cursor-pointer"
                          >
                            All Cuts
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0.15}
                      max={2.0}
                      step={0.05}
                      value={Math.max(0.15, Math.min(2.0, selectedClip.transitionDuration || 0.55))}
                      onChange={(e) =>
                        onUpdateClip(selectedClip.id, {
                          transitionDuration: Number(e.target.value),
                        })
                      }
                      className="nle-slider w-full"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#8b949e]">Color Filter</span>
                    <select
                      value={selectedClip.filter}
                      onChange={(e) => onUpdateClip(selectedClip.id, { filter: e.target.value as FilterId })}
                      className="w-full bg-[#13161a] border border-[#2c333e] rounded px-2 py-1 text-[11px] text-white outline-none"
                    >
                      {FILTER_PRESETS.map((f) => (
                        <option key={f.id} value={f.id}>{f.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#8b949e]">Visual Effect</span>
                    <select
                      value={selectedClip.effect}
                      onChange={(e) => onUpdateClip(selectedClip.id, { effect: e.target.value as EffectId })}
                      className="w-full bg-[#13161a] border border-[#2c333e] rounded px-2 py-1 text-[11px] text-white outline-none"
                    >
                      {EFFECT_PRESETS.map((e) => (
                        <option key={e.id} value={e.id}>{e.name}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <KeyframeEditor
                  clip={selectedClip}
                  currentTime={currentTime}
                  onUpdateClip={onUpdateClip}
                  onSeek={onSeek}
                />
                <LutPanel
                  clip={selectedClip}
                  onUpdateClip={onUpdateClip}
                  onApplyLutToAll={onApplyLutToAll}
                />
                <SliderField
                  label="Brightness"
                  value={selectedClip.brightness ?? 100}
                  min={50}
                  max={160}
                  unit="%"
                  onChange={(v) => onUpdateClip(selectedClip.id, { brightness: v })}
                />
                <SliderField
                  label="Contrast"
                  value={selectedClip.contrast ?? 100}
                  min={50}
                  max={170}
                  unit="%"
                  onChange={(v) => onUpdateClip(selectedClip.id, { contrast: v })}
                />
                <SliderField
                  label="Saturation"
                  value={selectedClip.saturation ?? 100}
                  min={0}
                  max={200}
                  unit="%"
                  onChange={(v) => onUpdateClip(selectedClip.id, { saturation: v })}
                />
                <SpeedRampEditor
                  clip={selectedClip}
                  currentTime={currentTime}
                  onUpdateClip={onUpdateClip}
                  onSeek={onSeek}
                />
              </div>
            )}

            {/* Audio controls */}
            {(selectedClip.kind === "audio" || selectedClip.kind === "video") && (
              <div className="space-y-2.5 pt-2 border-t border-[#242a33]">
                <SliderField
                  label="Volume"
                  value={Math.round((selectedClip.volume ?? 1) * 100)}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(v) => onUpdateClip(selectedClip.id, { volume: v / 100 })}
                />
                <SliderField
                  label="Fade In"
                  value={Number((selectedClip.fadeIn || 0).toFixed(1))}
                  min={0}
                  max={3}
                  step={0.1}
                  unit="s"
                  onChange={(v) => onUpdateClip(selectedClip.id, { fadeIn: v })}
                />
                <SliderField
                  label="Fade Out"
                  value={Number((selectedClip.fadeOut || 0).toFixed(1))}
                  min={0}
                  max={3}
                  step={0.1}
                  unit="s"
                  onChange={(v) => onUpdateClip(selectedClip.id, { fadeOut: v })}
                />
                {selectedClip.audioMood && (
                  <label className="flex items-center justify-between gap-2 pt-1 text-[11px] text-[#cbd5e1] cursor-pointer">
                    <span>Auto-duck under voiceover</span>
                    <input
                      type="checkbox"
                      checked={selectedClip.autoDuck !== false}
                      onChange={(e) => onUpdateClip(selectedClip.id, { autoDuck: e.target.checked })}
                      className="accent-[#14b8a6]"
                    />
                  </label>
                )}
                <AudioMasteringPanel
                  clip={selectedClip}
                  onUpdateClip={onUpdateClip}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

function SliderField({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[#8b949e]">{label}</span>
        <span className="font-mono tabular-nums text-[#dce2e8]">
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="nle-slider w-full"
      />
    </div>
  );
}
