import { useRef, useState } from "react";
import {
  Folder,
  FolderPlus,
  HardDriveUpload,
  Mic,
  MonitorUp,
  Plus,
  Play,
  Search,
  Sparkles,
  Trash2,
  Volume2,
  Wand2,
} from "lucide-react";
import {
  CategoryTab,
  EffectId,
  FilterId,
  MediaAsset,
  MusicMood,
  SceneThemeId,
  StickerId,
  TitleStyleId,
  TransitionId,
  formatTimecode,
} from "../types/editor";
import {
  AUDIO_LIBRARY,
  EFFECT_PRESETS,
  FILTER_PRESETS,
  SCENE_THEMES,
  STICKER_PRESETS,
  TITLE_PRESETS,
  TRANSITION_PRESETS,
  VIDEO_TEMPLATES,
  VideoTemplate,
} from "../data/presets";
import { ScenePreviewThumb } from "./ScenePreviewThumb";

interface MediaBrowserProps {
  activeTab: CategoryTab;
  assets: MediaAsset[];
  selectedAssetId: string | null;
  onSelectAsset: (asset: MediaAsset) => void;
  onImportFiles: (files: FileList) => void;
  onDeleteAsset: (assetId: string) => void;
  onAddAssetToTimeline: (asset: MediaAsset) => void;
  onAddSceneToTimeline: (theme: SceneThemeId, name: string, duration: number) => void;
  onPreviewScene: (theme: SceneThemeId, name: string, duration: number) => void;
  onAddAudioToTimeline: (item: {
    name: string;
    duration: number;
    mood?: MusicMood;
    isSfx?: boolean;
    sfxKind?: "whoosh" | "pop" | "impact" | "chime";
  }) => void;
  onPreviewAudio: (mood?: MusicMood, sfxKind?: "whoosh" | "pop" | "impact" | "chime") => void;
  onAddTitleToTimeline: (preset: {
    style: TitleStyleId;
    name: string;
    title: string;
    subtitle: string;
    posY: number;
    fontSize: number;
    color: string;
    bg: string;
    animation: "fade" | "slide-up" | "typewriter" | "pop";
  }) => void;
  onAddStickerToTimeline: (sticker: { id: StickerId; name: string }) => void;
  onApplyTransition: (tr: TransitionId) => void;
  onApplyTransitionToAll?: (tr: TransitionId) => void;
  onApplyEffect: (ef: EffectId) => void;
  onApplyFilter: (fl: FilterId) => void;
  onApplyTemplate: (tpl: VideoTemplate) => void;
  onOpenAIStudio: (tab: "script" | "builder" | "text2video") => void;
  onOpenRecorder: (mode: "screen" | "webcam" | "mic") => void;
  onOpenVoiceoverModal: () => void;
}

type MediaFolderFilter = "all" | "project" | "ai-generated" | "recordings";

export function MediaBrowser({
  activeTab,
  assets,
  selectedAssetId,
  onSelectAsset,
  onImportFiles,
  onDeleteAsset,
  onAddAssetToTimeline,
  onAddSceneToTimeline,
  onPreviewScene,
  onAddAudioToTimeline,
  onPreviewAudio,
  onAddTitleToTimeline,
  onAddStickerToTimeline,
  onApplyTransition,
  onApplyTransitionToAll,
  onApplyEffect,
  onApplyFilter,
  onApplyTemplate,
  onOpenAIStudio,
  onOpenRecorder,
  onOpenVoiceoverModal,
}: MediaBrowserProps) {
  const [search, setSearch] = useState("");
  const [folderFilter, setFolderFilter] = useState<MediaFolderFilter>("all");
  const [transitionCategory, setTransitionCategory] = useState<"all" | "slide" | "wipe" | "zoom" | "fade">("all");
  const [lastTransition, setLastTransition] = useState<TransitionId>("slide-left");
  const [isDragging, setIsDragging] = useState(false);
  const [hoveredTheme, setHoveredTheme] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const q = search.trim().toLowerCase();

  const filteredAssets = assets.filter((a) => {
    if (folderFilter !== "all" && a.folder !== folderFilter) return false;
    if (q && !a.name.toLowerCase().includes(q)) return false;
    return true;
  });

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onImportFiles(e.dataTransfer.files);
    }
  };

  return (
    <section className="flex h-full bg-[#191c20] border-r border-[#262b33] min-w-0 overflow-hidden">
      {/* Left mini folder tree */}
      <aside className="hidden lg:flex w-[142px] shrink-0 flex-col bg-[#15181c] border-r border-[#232830] py-2 px-1.5 text-[12px] overflow-y-auto nle-scroll">
        {activeTab === "media" && (
          <>
            <div className="px-2 py-1 text-[11px] font-semibold text-[#7d8794]">Project Media</div>
            <button
              onClick={() => setFolderFilter("all")}
              className={`flex items-center gap-2 px-2 py-1.5 rounded text-left cursor-pointer transition-colors ${
                folderFilter === "all" ? "bg-[#222830] text-[#2dd4bf]" : "text-[#b6bec8] hover:bg-[#1e232a]"
              }`}
            >
              <Folder className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">All Media</span>
            </button>
            <button
              onClick={() => setFolderFilter("project")}
              className={`flex items-center gap-2 px-2 py-1.5 rounded text-left cursor-pointer transition-colors ${
                folderFilter === "project" ? "bg-[#222830] text-[#2dd4bf]" : "text-[#b6bec8] hover:bg-[#1e232a]"
              }`}
            >
              <FolderPlus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Imported</span>
            </button>
            <button
              onClick={() => setFolderFilter("ai-generated")}
              className={`flex items-center gap-2 px-2 py-1.5 rounded text-left cursor-pointer transition-colors ${
                folderFilter === "ai-generated" ? "bg-[#222830] text-[#2dd4bf]" : "text-[#b6bec8] hover:bg-[#1e232a]"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">AI Created</span>
            </button>
            <button
              onClick={() => setFolderFilter("recordings")}
              className={`flex items-center gap-2 px-2 py-1.5 rounded text-left cursor-pointer transition-colors ${
                folderFilter === "recordings" ? "bg-[#222830] text-[#2dd4bf]" : "text-[#b6bec8] hover:bg-[#1e232a]"
              }`}
            >
              <MonitorUp className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Recordings</span>
            </button>
            <div className="my-2 border-t border-[#232830]" />
            <div className="px-2 py-1 text-[11px] font-semibold text-[#7d8794]">AI Creators</div>
            <button
              onClick={() => onOpenAIStudio("script")}
              className="flex items-center gap-2 px-2 py-1.5 rounded text-left text-[#c4ccd4] hover:bg-[#1e232a] hover:text-[#2dd4bf] cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">AI Script</span>
            </button>
            <button
              onClick={() => onOpenAIStudio("text2video")}
              className="flex items-center gap-2 px-2 py-1.5 rounded text-left text-[#c4ccd4] hover:bg-[#1e232a] hover:text-[#2dd4bf] cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Text to Video</span>
            </button>
            <button
              onClick={onOpenVoiceoverModal}
              className="flex items-center gap-2 px-2 py-1.5 rounded text-left text-[#c4ccd4] hover:bg-[#1e232a] hover:text-[#2dd4bf] cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">AI Voiceover</span>
            </button>
          </>
        )}
        {activeTab !== "media" && (
          <div className="px-2 py-1.5 text-[11px] text-[#8b949e] leading-relaxed">
            <div className="font-semibold text-[#dce2e8] mb-1 capitalize">{activeTab}</div>
            Click any item to add it to your timeline or apply it to the selected clip.
          </div>
        )}
      </aside>

      {/* Main browser area */}
      <div
        className={`flex-1 flex flex-col min-w-0 overflow-hidden ${isDragging ? "ring-2 ring-inset ring-[#14b8a6]" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        {/* Top toolbar */}
        <div className="px-3 py-2 border-b border-[#242932] flex items-center gap-2 shrink-0 flex-wrap">
          {activeTab === "media" && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="video/*,image/*,audio/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    onImportFiles(e.target.files);
                    e.target.value = "";
                  }
                }}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#232830] hover:bg-[#2c333e] text-[12px] text-[#e6eaee] whitespace-nowrap cursor-pointer"
              >
                <HardDriveUpload className="w-3.5 h-3.5 text-[#2dd4bf]" />
                Import Movie / Video
              </button>
              <button
                onClick={() => onOpenRecorder("screen")}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#232830] hover:bg-[#2c333e] text-[12px] text-[#c4ccd4] whitespace-nowrap cursor-pointer"
              >
                <MonitorUp className="w-3.5 h-3.5" />
                Record
              </button>
            </>
          )}

          {activeTab === "audio" && (
            <button
              onClick={onOpenVoiceoverModal}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#14b8a6]/15 hover:bg-[#14b8a6]/25 border border-[#14b8a6]/30 text-[12px] font-medium text-[#2dd4bf] whitespace-nowrap cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5" />
              AI Voiceover
            </button>
          )}

          <div className="relative flex-1 min-w-[120px]">
            <Search className="w-3.5 h-3.5 text-[#75808e] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${activeTab}...`}
              className="w-full bg-[#13161a] border border-[#282e37] focus:border-[#14b8a6] rounded pl-7 pr-2.5 py-1 text-[12px] text-[#e6eaee] placeholder:text-[#6b7582] outline-none"
            />
          </div>
        </div>

        {/* Scrollable grid content */}
        <div className="flex-1 overflow-y-auto p-3 nle-scroll">
          {/* MEDIA TAB */}
          {activeTab === "media" && (
            <div className="space-y-3">
              {/* Dropzone / Import + Grid */}
              <div className="grid grid-cols-2 xl:grid-cols-3 gap-2.5">
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="aspect-video rounded-md border border-dashed border-[#343b46] hover:border-[#14b8a6] bg-[#14171b] hover:bg-[#171e22] flex flex-col items-center justify-center gap-1.5 text-[#9ca6b3] hover:text-[#2dd4bf] transition-colors cursor-pointer"
                >
                  <Plus className="w-6 h-6" />
                  <span className="text-[11px] font-medium">Import Movie / Long Video</span>
                </button>

                {filteredAssets.map((asset) => {
                  const selected = selectedAssetId === asset.id;
                  return (
                    <div
                      key={asset.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          "application/x-cutflow-drag",
                          JSON.stringify({ type: "asset", assetId: asset.id })
                        );
                        e.dataTransfer.effectAllowed = "copy";
                      }}
                      onClick={() => onSelectAsset(asset)}
                      className={`group rounded-md overflow-hidden bg-[#13161a] border transition-colors cursor-grab active:cursor-grabbing ${
                        selected ? "border-[#14b8a6]" : "border-[#272d36] hover:border-[#3d4654]"
                      }`}
                    >
                      <div className="relative aspect-video bg-[#0d1014] overflow-hidden">
                        {asset.type === "video" && asset.url ? (
                          <video src={asset.url} className="w-full h-full object-cover" muted />
                        ) : asset.type === "image" && asset.url ? (
                          <img src={asset.url} alt={asset.name} className="w-full h-full object-cover" />
                        ) : asset.type === "audio" ? (
                          <div className="w-full h-full flex flex-col items-center justify-center bg-[#18222c] text-[#60a5fa] gap-1">
                            <Volume2 className="w-6 h-6" />
                            <span className="text-[10px] font-medium text-[#93c5fd]">Audio Clip</span>
                          </div>
                        ) : (
                          <ScenePreviewThumb
                            theme={asset.sceneTheme || "castle-trails"}
                            animate={hoveredTheme === asset.id}
                          />
                        )}
                        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-mono tabular-nums text-white">
                          {formatTimecode(asset.duration)}
                        </span>
                        <div className="absolute bottom-1 right-1 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteAsset(asset.id);
                            }}
                            title="Delete asset"
                            className="p-1 rounded bg-black/75 hover:bg-rose-600 text-white cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onAddAssetToTimeline(asset);
                            }}
                            title="Add to timeline"
                            className="p-1 rounded bg-[#14b8a6] hover:bg-[#0d9488] text-[#091211] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <div className="px-2 py-1 text-[11px] text-[#dce2e8] truncate">
                        {asset.name}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Quick create cards mirroring Filmora screenshot 1 */}
              <div className="pt-2 border-t border-[#242932]">
                <div className="text-[11px] text-[#7d8794] mb-2">
                  Create scenes instantly with free studio tools
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => onOpenAIStudio("text2video")}
                    className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-md bg-[#20242b] hover:bg-[#272d36] border border-[#2c333e] hover:border-[#14b8a6]/60 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-[#2dd4bf]" />
                    <span className="text-[12px] font-medium text-[#e6eaee]">Text to Video</span>
                  </button>
                  <button
                    onClick={() => onOpenRecorder("screen")}
                    className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-md bg-[#20242b] hover:bg-[#272d36] border border-[#2c333e] hover:border-[#14b8a6]/60 transition-colors cursor-pointer"
                  >
                    <MonitorUp className="w-4 h-4 text-[#9ca6b3]" />
                    <span className="text-[12px] font-medium text-[#e6eaee]">Record PC Screen</span>
                  </button>
                </div>
                <button
                  onClick={() => onOpenAIStudio("script")}
                  className="mt-2 w-full flex items-center justify-center gap-2 py-2 rounded-md bg-[#14b8a6]/12 hover:bg-[#14b8a6]/22 border border-[#14b8a6]/30 text-[12px] font-medium text-[#2dd4bf] transition-colors cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  Write Unlimited AI Video Script
                </button>
              </div>
            </div>
          )}

          {/* STOCK MEDIA TAB */}
          {activeTab === "stock" && (
            <div className="grid grid-cols-2 gap-2.5">
              {SCENE_THEMES.filter(
                (t) =>
                  !q ||
                  t.name.toLowerCase().includes(q) ||
                  t.category.toLowerCase().includes(q)
              ).map((scene) => (
                <div
                  key={scene.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(
                      "application/x-cutflow-drag",
                      JSON.stringify({
                        type: "scene",
                        theme: scene.id,
                        name: scene.name,
                        duration: scene.duration,
                      })
                    );
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onMouseEnter={() => setHoveredTheme(scene.id)}
                  onMouseLeave={() => setHoveredTheme(null)}
                  onClick={() => onPreviewScene(scene.id, scene.name, scene.duration)}
                  className="group rounded-md overflow-hidden bg-[#13161a] border border-[#272d36] hover:border-[#14b8a6] transition-colors cursor-grab active:cursor-grabbing"
                >
                  <div className="relative aspect-video overflow-hidden">
                    <ScenePreviewThumb
                      theme={scene.id}
                      animate={hoveredTheme === scene.id}
                    />
                    <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-mono tabular-nums text-white">
                      {formatTimecode(scene.duration)}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddSceneToTimeline(scene.id, scene.name, scene.duration);
                      }}
                      title="Add to timeline"
                      className="absolute bottom-1 right-1 p-1 rounded bg-[#14b8a6] hover:bg-[#0d9488] text-[#091211] opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="px-2 py-1.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#e6eaee] truncate">{scene.name}</span>
                    <span className="text-[10px] text-[#7d8794] shrink-0">{scene.category}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* AUDIO TAB */}
          {activeTab === "audio" && (
            <div className="space-y-1.5">
              {AUDIO_LIBRARY.filter(
                (a) =>
                  !q ||
                  a.name.toLowerCase().includes(q) ||
                  a.category.toLowerCase().includes(q)
              ).map((item) => (
                <div
                  key={item.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(
                      "application/x-cutflow-drag",
                      JSON.stringify({
                        type: "audio",
                        item: {
                          name: item.name,
                          duration: item.duration,
                          mood: item.mood,
                          isSfx: item.isSfx,
                          sfxKind: item.sfxKind,
                        },
                      })
                    );
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md bg-[#14171b] border border-[#262b33] hover:border-[#3c4552] transition-colors cursor-grab active:cursor-grabbing"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      onClick={() => onPreviewAudio(item.mood, item.sfxKind)}
                      title="Preview sound"
                      className="w-7 h-7 rounded bg-[#222933] hover:bg-[#14b8a6] text-[#c4ccd4] hover:text-[#091211] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    >
                      <Play className="w-3 h-3 ml-0.5" />
                    </button>
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium text-[#e6eaee] truncate">{item.name}</div>
                      <div className="text-[10px] text-[#7d8794] tabular-nums">
                        {item.category} · {formatTimecode(item.duration)}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() =>
                      onAddAudioToTimeline({
                        name: item.name,
                        duration: item.duration,
                        mood: item.mood,
                        isSfx: item.isSfx,
                        sfxKind: item.sfxKind,
                      })
                    }
                    className="p-1.5 rounded bg-[#222830] hover:bg-[#14b8a6] text-[#dce2e8] hover:text-[#091211] transition-colors shrink-0 cursor-pointer"
                    title="Add to audio track"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* TITLES TAB */}
          {activeTab === "titles" && (
            <div className="grid grid-cols-2 gap-2.5">
              {TITLE_PRESETS.filter(
                (t) => !q || t.name.toLowerCase().includes(q)
              ).map((preset) => (
                <button
                  key={preset.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(
                      "application/x-cutflow-drag",
                      JSON.stringify({
                        type: "title",
                        preset: {
                          style: preset.id,
                          name: preset.name,
                          title: preset.sampleTitle,
                          subtitle: preset.sampleSubtitle,
                          posY: preset.posY,
                          fontSize: preset.fontSize,
                          color: preset.color,
                          bg: preset.bg,
                          animation: preset.animation,
                        },
                      })
                    );
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() =>
                    onAddTitleToTimeline({
                      style: preset.id,
                      name: preset.name,
                      title: preset.sampleTitle,
                      subtitle: preset.sampleSubtitle,
                      posY: preset.posY,
                      fontSize: preset.fontSize,
                      color: preset.color,
                      bg: preset.bg,
                      animation: preset.animation,
                    })
                  }
                  className="group text-left rounded-md overflow-hidden bg-[#121518] border border-[#272d36] hover:border-[#14b8a6] transition-colors cursor-grab active:cursor-grabbing"
                >
                  <div className="aspect-video flex flex-col items-center justify-center p-2 bg-gradient-to-br from-[#1d2229] to-[#111316] relative">
                    <span
                      className="text-[11px] font-display font-bold text-center leading-tight line-clamp-2"
                      style={{ color: preset.color }}
                    >
                      {preset.sampleTitle}
                    </span>
                    {preset.sampleSubtitle && (
                      <span className="text-[9px] text-[#9ca6b3] mt-0.5 text-center truncate w-full">
                        {preset.sampleSubtitle}
                      </span>
                    )}
                    <span className="absolute bottom-1 right-1 p-0.5 rounded bg-[#14b8a6] text-[#091211] opacity-0 group-hover:opacity-100 transition-opacity">
                      <Plus className="w-3 h-3" />
                    </span>
                  </div>
                  <div className="px-2 py-1 text-[11px] text-[#dce2e8] truncate">{preset.name}</div>
                </button>
              ))}
            </div>
          )}

          {/* TRANSITIONS TAB */}
          {activeTab === "transitions" && (
            <div className="space-y-2.5">
              {/* Category Filter Pills + Apply All Cuts */}
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1">
                  {([
                    { id: "all", label: "All" },
                    { id: "slide", label: "Slide" },
                    { id: "wipe", label: "Wipe" },
                    { id: "zoom", label: "Zoom" },
                    { id: "fade", label: "Fade" },
                  ] as const).map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => setTransitionCategory(cat.id)}
                      className={`px-2 py-0.5 rounded text-[10px] font-medium border cursor-pointer transition-colors ${
                        transitionCategory === cat.id
                          ? "bg-[#14b8a6]/20 border-[#14b8a6]/60 text-[#2dd4bf]"
                          : "bg-[#14171b] border-[#272d36] text-[#8b949e] hover:text-white"
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
                {onApplyTransitionToAll && (
                  <button
                    onClick={() => onApplyTransitionToAll(lastTransition)}
                    title="Apply the last clicked transition across every adjacent cut"
                    className="px-2 py-0.5 rounded bg-[#232933] hover:bg-[#14b8a6]/25 border border-[#323a46] hover:border-[#14b8a6]/50 text-[10px] text-[#dce2e8] hover:text-[#2dd4bf] cursor-pointer whitespace-nowrap"
                  >
                    Apply All Cuts
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                {TRANSITION_PRESETS.filter((t) => {
                  if (transitionCategory !== "all" && t.category !== transitionCategory && t.category !== "cut") {
                    return false;
                  }
                  return !q || t.name.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q);
                }).map((tr) => (
                  <button
                    key={tr.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        "application/x-cutflow-drag",
                        JSON.stringify({ type: "transition", transition: tr.id, duration: tr.defaultDuration })
                      );
                      e.dataTransfer.effectAllowed = "copy";
                    }}
                    onClick={() => {
                      setLastTransition(tr.id);
                      onApplyTransition(tr.id);
                    }}
                    className={`group rounded-md bg-[#14171b] border p-2 text-left transition-colors cursor-pointer ${
                      lastTransition === tr.id
                        ? "border-[#14b8a6]/80 bg-[#14b8a6]/10"
                        : "border-[#272d36] hover:border-[#14b8a6]"
                    }`}
                  >
                    {/* Visual transition direction preview */}
                    <div className="h-9 rounded bg-[#0c0f12] border border-[#20262f] mb-1.5 relative overflow-hidden flex items-center justify-center">
                      <svg viewBox="0 0 64 28" className="w-full h-full">
                        {/* Outgoing panel A */}
                        <rect x="0" y="0" width="64" height="28" fill="#18222c" />
                        {tr.id === "fade" && (
                          <>
                            <rect x="20" y="0" width="44" height="28" fill="#14b8a6" opacity="0.45" />
                            <rect x="36" y="0" width="28" height="28" fill="#2dd4bf" opacity="0.6" />
                          </>
                        )}
                        {tr.id === "flash" && (
                          <>
                            <rect x="26" y="0" width="12" height="28" fill="#f8fafc" opacity="0.85" />
                          </>
                        )}
                        {tr.id === "slide-left" && (
                          <>
                            <rect x="28" y="0" width="36" height="28" fill="#14b8a6" opacity="0.55" />
                            <path d="M40 14 H20 M25 9 L19 14 L25 19" stroke="#e2e8f0" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                          </>
                        )}
                        {tr.id === "slide-right" && (
                          <>
                            <rect x="0" y="0" width="36" height="28" fill="#14b8a6" opacity="0.55" />
                            <path d="M24 14 H44 M39 9 L45 14 L39 19" stroke="#e2e8f0" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                          </>
                        )}
                        {tr.id === "slide-up" && (
                          <>
                            <rect x="0" y="12" width="64" height="16" fill="#14b8a6" opacity="0.55" />
                            <path d="M32 22 V6 M27 11 L32 6 L37 11" stroke="#e2e8f0" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                          </>
                        )}
                        {tr.id === "slide-down" && (
                          <>
                            <rect x="0" y="0" width="64" height="16" fill="#14b8a6" opacity="0.55" />
                            <path d="M32 6 V22 M27 17 L32 22 L37 17" stroke="#e2e8f0" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                          </>
                        )}
                        {tr.id === "wipe" && (
                          <>
                            <rect x="0" y="0" width="34" height="28" fill="#14b8a6" opacity="0.6" />
                            <line x1="34" y1="0" x2="34" y2="28" stroke="#5eead4" strokeWidth="2" />
                          </>
                        )}
                        {tr.id === "wipe-left" && (
                          <>
                            <rect x="30" y="0" width="34" height="28" fill="#14b8a6" opacity="0.6" />
                            <line x1="30" y1="0" x2="30" y2="28" stroke="#5eead4" strokeWidth="2" />
                          </>
                        )}
                        {tr.id === "wipe-up" && (
                          <>
                            <rect x="0" y="13" width="64" height="15" fill="#14b8a6" opacity="0.6" />
                            <line x1="0" y1="13" x2="64" y2="13" stroke="#5eead4" strokeWidth="2" />
                          </>
                        )}
                        {tr.id === "wipe-down" && (
                          <>
                            <rect x="0" y="0" width="64" height="15" fill="#14b8a6" opacity="0.6" />
                            <line x1="0" y1="15" x2="64" y2="15" stroke="#5eead4" strokeWidth="2" />
                          </>
                        )}
                        {tr.id === "wipe-diagonal" && (
                          <>
                            <polygon points="0,0 40,0 24,28 0,28" fill="#14b8a6" opacity="0.6" />
                            <line x1="40" y1="0" x2="24" y2="28" stroke="#5eead4" strokeWidth="2" />
                          </>
                        )}
                        {tr.id === "wipe-circle" && (
                          <>
                            <circle cx="32" cy="14" r="10" fill="#14b8a6" opacity="0.55" stroke="#5eead4" strokeWidth="1.6" />
                          </>
                        )}
                        {tr.id === "zoom" && (
                          <>
                            <rect x="20" y="7" width="24" height="14" fill="none" stroke="#5eead4" strokeWidth="1.4" />
                            <rect x="10" y="2" width="44" height="24" fill="none" stroke="#2dd4bf" strokeWidth="1" strokeDasharray="3 2" opacity="0.7" />
                          </>
                        )}
                        {tr.id === "zoom-out" && (
                          <>
                            <rect x="8" y="2" width="48" height="24" fill="none" stroke="#5eead4" strokeWidth="1.3" opacity="0.55" />
                            <rect x="22" y="8" width="20" height="12" fill="#14b8a6" opacity="0.5" stroke="#e2e8f0" strokeWidth="1" />
                          </>
                        )}
                        {tr.id === "zoom-spin" && (
                          <>
                            <g transform="translate(32 14) rotate(-14)">
                              <rect x="-12" y="-7" width="24" height="14" fill="#14b8a6" opacity="0.5" stroke="#5eead4" strokeWidth="1.3" />
                            </g>
                            <path d="M20 6 A14 14 0 0 1 44 6" stroke="#f59e0b" strokeWidth="1.3" fill="none" />
                          </>
                        )}
                        {tr.id === "none" && (
                          <line x1="32" y1="0" x2="32" y2="28" stroke="#64748b" strokeWidth="1.5" strokeDasharray="2 2" />
                        )}
                      </svg>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-[#e6eaee] truncate">{tr.name}</span>
                      {tr.defaultDuration > 0 && (
                        <span className="text-[9px] font-mono tabular-nums text-[#7d8794] shrink-0">
                          {tr.defaultDuration.toFixed(1)}s
                        </span>
                      )}
                    </div>
                    <div className="text-[9.5px] text-[#7d8794] mt-0.5 truncate">{tr.desc}</div>
                  </button>
                ))}
              </div>
              <div className="text-[10px] text-[#6d7886] text-center">
                Click to apply to selected clip, or drag onto any timeline clip.
              </div>
            </div>
          )}

          {/* EFFECTS TAB */}
          {activeTab === "effects" && (
            <div className="grid grid-cols-2 gap-2.5">
              {EFFECT_PRESETS.filter(
                (e) => !q || e.name.toLowerCase().includes(q)
              ).map((ef) => (
                <button
                  key={ef.id}
                  onClick={() => onApplyEffect(ef.id)}
                  className="rounded-md bg-[#14171b] border border-[#272d36] hover:border-[#14b8a6] p-2.5 text-left transition-colors cursor-pointer"
                >
                  <div className="text-[12px] font-medium text-[#e6eaee]">{ef.name}</div>
                  <div className="text-[10px] text-[#7d8794] mt-0.5">{ef.desc}</div>
                </button>
              ))}
            </div>
          )}

          {/* FILTERS TAB */}
          {activeTab === "filters" && (
            <div className="grid grid-cols-2 gap-2.5">
              {FILTER_PRESETS.filter(
                (f) => !q || f.name.toLowerCase().includes(q)
              ).map((fl) => (
                <button
                  key={fl.id}
                  onClick={() => onApplyFilter(fl.id)}
                  className="group rounded-md overflow-hidden bg-[#14171b] border border-[#272d36] hover:border-[#14b8a6] transition-colors text-left cursor-pointer"
                >
                  <div className="aspect-video overflow-hidden">
                    <ScenePreviewThumb theme="castle-trails" filter={fl.id} width={160} height={90} />
                  </div>
                  <div className="px-2 py-1 text-[11px] text-[#dce2e8] truncate">{fl.name}</div>
                </button>
              ))}
            </div>
          )}

          {/* STICKERS TAB */}
          {activeTab === "stickers" && (
            <div className="grid grid-cols-2 gap-2.5">
              {STICKER_PRESETS.filter(
                (s) => !q || s.name.toLowerCase().includes(q)
              ).map((st) => (
                <button
                  key={st.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(
                      "application/x-cutflow-drag",
                      JSON.stringify({ type: "sticker", sticker: { id: st.id, name: st.name } })
                    );
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() => onAddStickerToTimeline({ id: st.id, name: st.name })}
                  className="rounded-md bg-[#14171b] border border-[#272d36] hover:border-[#14b8a6] p-3 flex flex-col items-center gap-2 transition-colors cursor-grab active:cursor-grabbing"
                >
                  <span
                    className="px-2.5 py-1 rounded text-[10px] font-bold tracking-wide text-white"
                    style={{ backgroundColor: st.color === "#e6eaee" ? "#334155" : st.color }}
                  >
                    {st.label}
                  </span>
                  <span className="text-[11px] text-[#c4ccd4] truncate">{st.name}</span>
                </button>
              ))}
            </div>
          )}

          {/* TEMPLATES TAB */}
          {activeTab === "templates" && (
            <div className="space-y-2.5">
              {VIDEO_TEMPLATES.filter(
                (t) => !q || t.name.toLowerCase().includes(q)
              ).map((tpl) => (
                <div
                  key={tpl.id}
                  className="rounded-md overflow-hidden bg-[#14171b] border border-[#272d36] hover:border-[#14b8a6] transition-colors"
                >
                  <div className="relative h-24 overflow-hidden">
                    <ScenePreviewThumb
                      theme={
                        tpl.id === "tpl_viral_short"
                          ? "cosmos-nebula"
                          : tpl.id === "tpl_product_launch"
                          ? "editorial-studio"
                          : "castle-trails"
                      }
                      width={320}
                      height={140}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent flex items-end p-2.5">
                      <div className="flex items-center justify-between w-full gap-2">
                        <div>
                          <div className="text-[12px] font-semibold text-white">{tpl.name}</div>
                          <div className="text-[10px] text-[#cbd5e1] tabular-nums">
                            {tpl.aspectRatio} · {formatTimecode(tpl.duration)} · {tpl.category}
                          </div>
                        </div>
                        <button
                          onClick={() => onApplyTemplate(tpl)}
                          className="px-2.5 py-1 rounded bg-[#14b8a6] hover:bg-[#0d9488] text-[#091211] text-[11px] font-semibold shrink-0 cursor-pointer"
                        >
                          Use
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
