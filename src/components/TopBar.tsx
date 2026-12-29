import { useEffect, useRef, useState } from "react";
import {
  Clapperboard,
  Download,
  FolderOpen,
  FolderPlus,
  Keyboard,
  Save,
  Smartphone,
  Sparkles,
  Undo2,
  Redo2,
  Scissors,
  Trash2,
  Video,
  Mic,
  FileText,
  Captions,
} from "lucide-react";

interface TopBarProps {
  projectName: string;
  onRenameProject: (name: string) => void;
  onNewProject: () => void;
  onOpenProjects: () => void;
  onSaveProject: () => void;
  onLoadSample: () => void;
  onImportClick: () => void;
  onExportClick: () => void;
  onOpenAIStudio: (tab: "script" | "builder" | "text2video") => void;
  onOpenRecorder: (mode: "screen" | "webcam" | "mic") => void;
  onOpenCaptions: () => void;
  onOpenShortcuts: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onSplit: () => void;
  onDelete: () => void;
  onCloseGaps: () => void;
  onReframeVertical: () => void;
  onToggleSnap: () => void;
  snapEnabled: boolean;
  onFitTimeline: () => void;
  lastSavedText: string;
}

type MenuKey = "file" | "edit" | "tools" | "view" | "help" | null;

export function TopBar({
  projectName,
  onRenameProject,
  onNewProject,
  onOpenProjects,
  onSaveProject,
  onLoadSample,
  onImportClick,
  onExportClick,
  onOpenAIStudio,
  onOpenRecorder,
  onOpenCaptions,
  onOpenShortcuts,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onSplit,
  onDelete,
  onCloseGaps,
  onReframeVertical,
  onToggleSnap,
  snapEnabled,
  onFitTimeline,
  lastSavedText,
}: TopBarProps) {
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(projectName);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraftName(projectName);
  }, [projectName]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener("mousedown", onDocClick);
    return () => window.removeEventListener("mousedown", onDocClick);
  }, []);

  const commitName = () => {
    setEditingName(false);
    const cleaned = draftName.trim() || "Untitled";
    onRenameProject(cleaned);
    setDraftName(cleaned);
  };

  const menuBtnClass = (key: Exclude<MenuKey, null>) =>
    `px-2.5 py-1 text-[12px] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
      openMenu === key
        ? "bg-[#252a32] text-white"
        : "text-[#c4ccd4] hover:bg-[#21252b] hover:text-white"
    }`;

  const itemClass =
    "w-full flex items-center justify-between gap-6 px-3 py-1.5 text-[12px] text-[#dce2e8] hover:bg-[#14b8a6]/20 hover:text-white transition-colors text-left cursor-pointer whitespace-nowrap";

  return (
    <header
      ref={barRef}
      className="h-10 bg-[#14171a] border-b border-[#262b33] flex items-center justify-between px-3 gap-4 select-none shrink-0 relative z-40"
    >
      {/* Left: Wordmark + Desktop NLE Menus */}
      <div className="flex items-center gap-3 min-w-0 shrink-0">
        <div className="flex items-center gap-2 pr-2 border-r border-[#262b33] shrink-0">
          <div className="w-6 h-6 rounded bg-[#14b8a6] flex items-center justify-center shrink-0">
            <Clapperboard className="w-3.5 h-3.5 text-[#0d1114]" strokeWidth={2.5} />
          </div>
          <span className="font-display font-bold text-[13px] tracking-tight text-[#f1f5f9] whitespace-nowrap">
            CutFlow Studio
          </span>
        </div>

        <nav className="hidden sm:flex items-center gap-0.5 relative">
          {/* File */}
          <div className="relative">
            <button onClick={() => setOpenMenu(openMenu === "file" ? null : "file")} className={menuBtnClass("file")}>
              File
            </button>
            {openMenu === "file" && (
              <div className="absolute left-0 top-full mt-1 w-52 bg-[#1c2026] border border-[#2f3640] rounded-md shadow-2xl py-1 z-50">
                <button className={itemClass} onClick={() => { setOpenMenu(null); onOpenProjects(); }}>
                  <span className="flex items-center gap-2"><FolderOpen className="w-3.5 h-3.5 text-[#2dd4bf]" /> Projects Library...</span>
                </button>
                <button className={itemClass} onClick={() => { setOpenMenu(null); onNewProject(); }}>
                  <span className="flex items-center gap-2"><FolderPlus className="w-3.5 h-3.5" /> New Project</span>
                </button>
                <button className={itemClass} onClick={() => { setOpenMenu(null); onLoadSample(); }}>
                  <span>Load Cinema Sample</span>
                </button>
                <div className="my-1 border-t border-[#2a303a]" />
                <button className={itemClass} onClick={() => { setOpenMenu(null); onImportClick(); }}>
                  <span>Import Media...</span>
                  <span className="text-[#7d8794] font-mono text-[10px]">Ctrl+I</span>
                </button>
                <button className={itemClass} onClick={() => { setOpenMenu(null); onSaveProject(); }}>
                  <span className="flex items-center gap-2"><Save className="w-3.5 h-3.5" /> Save Project</span>
                  <span className="text-[#7d8794] font-mono text-[10px]">Ctrl+S</span>
                </button>
                <div className="my-1 border-t border-[#2a303a]" />
                <button className={itemClass} onClick={() => { setOpenMenu(null); onExportClick(); }}>
                  <span className="flex items-center gap-2 text-[#2dd4bf]"><Download className="w-3.5 h-3.5" /> Export Video...</span>
                </button>
              </div>
            )}
          </div>

          {/* Edit */}
          <div className="relative">
            <button onClick={() => setOpenMenu(openMenu === "edit" ? null : "edit")} className={menuBtnClass("edit")}>
              Edit
            </button>
            {openMenu === "edit" && (
              <div className="absolute left-0 top-full mt-1 w-52 bg-[#1c2026] border border-[#2f3640] rounded-md shadow-2xl py-1 z-50">
                <button className={`${itemClass} ${!canUndo ? "opacity-40 pointer-events-none" : ""}`} onClick={() => { setOpenMenu(null); onUndo(); }}>
                  <span className="flex items-center gap-2"><Undo2 className="w-3.5 h-3.5" /> Undo</span>
                  <span className="text-[#7d8794] font-mono text-[10px]">Ctrl+Z</span>
                </button>
                <button className={`${itemClass} ${!canRedo ? "opacity-40 pointer-events-none" : ""}`} onClick={() => { setOpenMenu(null); onRedo(); }}>
                  <span className="flex items-center gap-2"><Redo2 className="w-3.5 h-3.5" /> Redo</span>
                  <span className="text-[#7d8794] font-mono text-[10px]">Ctrl+Y</span>
                </button>
                <div className="my-1 border-t border-[#2a303a]" />
                <button className={itemClass} onClick={() => { setOpenMenu(null); onSplit(); }}>
                  <span className="flex items-center gap-2"><Scissors className="w-3.5 h-3.5" /> Split at Playhead</span>
                  <span className="text-[#7d8794] font-mono text-[10px]">S</span>
                </button>
                <button className={itemClass} onClick={() => { setOpenMenu(null); onCloseGaps(); }}>
                  <span>Close Gaps (Ripple)</span>
                </button>
                <button className={itemClass} onClick={() => { setOpenMenu(null); onReframeVertical(); }}>
                  <span className="flex items-center gap-2"><Smartphone className="w-3.5 h-3.5 text-[#2dd4bf]" /> Reframe 9:16 Vertical</span>
                </button>
                <button className={itemClass} onClick={() => { setOpenMenu(null); onDelete(); }}>
                  <span className="flex items-center gap-2 text-rose-400"><Trash2 className="w-3.5 h-3.5" /> Delete Selected</span>
                  <span className="text-[#7d8794] font-mono text-[10px]">Del</span>
                </button>
              </div>
            )}
          </div>

          {/* Tools */}
          <div className="relative">
            <button onClick={() => setOpenMenu(openMenu === "tools" ? null : "tools")} className={menuBtnClass("tools")}>
              Tools
            </button>
            {openMenu === "tools" && (
              <div className="absolute left-0 top-full mt-1 w-56 bg-[#1c2026] border border-[#2f3640] rounded-md shadow-2xl py-1 z-50">
                <button className={itemClass} onClick={() => { setOpenMenu(null); onOpenAIStudio("script"); }}>
                  <span className="flex items-center gap-2"><FileText className="w-3.5 h-3.5 text-[#2dd4bf]" /> AI Script Writer</span>
                </button>
                <button className={itemClass} onClick={() => { setOpenMenu(null); onOpenAIStudio("text2video"); }}>
                  <span className="flex items-center gap-2"><Sparkles className="w-3.5 h-3.5 text-[#2dd4bf]" /> Text to Video Studio</span>
                </button>
                <button className={itemClass} onClick={() => { setOpenMenu(null); onOpenAIStudio("builder"); }}>
                  <span className="flex items-center gap-2"><Video className="w-3.5 h-3.5 text-[#2dd4bf]" /> Script to Timeline</span>
                </button>
                <div className="my-1 border-t border-[#2a303a]" />
                <button className={itemClass} onClick={() => { setOpenMenu(null); onOpenCaptions(); }}>
                  <span className="flex items-center gap-2"><Captions className="w-3.5 h-3.5" /> Auto-Captions (AI)</span>
                </button>
                <button className={itemClass} onClick={() => { setOpenMenu(null); onOpenRecorder("screen"); }}>
                  <span className="flex items-center gap-2"><Video className="w-3.5 h-3.5" /> Record PC Screen</span>
                </button>
                <button className={itemClass} onClick={() => { setOpenMenu(null); onOpenRecorder("mic"); }}>
                  <span className="flex items-center gap-2"><Mic className="w-3.5 h-3.5" /> Record Voiceover</span>
                </button>
              </div>
            )}
          </div>

          {/* View */}
          <div className="relative">
            <button onClick={() => setOpenMenu(openMenu === "view" ? null : "view")} className={menuBtnClass("view")}>
              View
            </button>
            {openMenu === "view" && (
              <div className="absolute left-0 top-full mt-1 w-48 bg-[#1c2026] border border-[#2f3640] rounded-md shadow-2xl py-1 z-50">
                <button className={itemClass} onClick={() => { setOpenMenu(null); onToggleSnap(); }}>
                  <span>Timeline Snapping</span>
                  <span className="text-[#2dd4bf] text-[11px]">{snapEnabled ? "On" : "Off"}</span>
                </button>
                <button className={itemClass} onClick={() => { setOpenMenu(null); onFitTimeline(); }}>
                  <span>Fit Timeline</span>
                </button>
              </div>
            )}
          </div>

          {/* Help */}
          <div className="relative">
            <button onClick={() => setOpenMenu(openMenu === "help" ? null : "help")} className={menuBtnClass("help")}>
              Help
            </button>
            {openMenu === "help" && (
              <div className="absolute left-0 top-full mt-1 w-48 bg-[#1c2026] border border-[#2f3640] rounded-md shadow-2xl py-1 z-50">
                <button className={itemClass} onClick={() => { setOpenMenu(null); onOpenShortcuts(); }}>
                  <span className="flex items-center gap-2"><Keyboard className="w-3.5 h-3.5" /> Keyboard Shortcuts</span>
                </button>
              </div>
            )}
          </div>
        </nav>
      </div>

      {/* Center: Editable Project Name */}
      <div className="flex items-center justify-center min-w-0">
        {editingName ? (
          <input
            autoFocus
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitName();
              if (e.key === "Escape") {
                setDraftName(projectName);
                setEditingName(false);
              }
            }}
            className="bg-[#232830] border border-[#14b8a6] rounded px-2 py-0.5 text-[12px] text-white text-center outline-none w-44"
          />
        ) : (
          <button
            onClick={() => setEditingName(true)}
            title="Click to rename project"
            className="text-[12px] font-medium text-[#d8dee6] hover:text-white px-2.5 py-0.5 rounded hover:bg-[#21252b] truncate max-w-[200px] cursor-pointer"
          >
            {projectName}
          </button>
        )}
        {lastSavedText && (
          <span className="hidden lg:inline ml-2 text-[11px] text-[#75808e] whitespace-nowrap">
            {lastSavedText}
          </span>
        )}
      </div>

      {/* Right: Studio Actions & Export */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={() => onOpenAIStudio("script")}
          className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded text-[12px] font-medium text-[#2dd4bf] bg-[#14b8a6]/12 hover:bg-[#14b8a6]/22 border border-[#14b8a6]/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          AI Script & Video
        </button>

        <button
          onClick={onSaveProject}
          title="Save Project (Ctrl+S)"
          className="p-1.5 rounded text-[#a9b2bd] hover:text-white hover:bg-[#21252b] transition-colors shrink-0 cursor-pointer"
        >
          <Save className="w-4 h-4" />
        </button>

        <button
          onClick={onExportClick}
          className="flex items-center gap-1.5 px-3.5 py-1 rounded text-[12px] font-semibold bg-[#14b8a6] hover:bg-[#0d9488] text-[#091211] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Export
        </button>
      </div>
    </header>
  );
}
