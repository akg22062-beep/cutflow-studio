import { useEffect, useRef, useState } from "react";
import { Copy, Download, FolderOpen, FolderPlus, Trash2, Upload, X } from "lucide-react";
import { formatTimecode } from "../types/editor";
import {
  SavedProjectRecord,
  deleteProjectRecord,
  listProjectRecords,
} from "../lib/projectStore";

interface ProjectManagerModalProps {
  activeProjectId: string;
  onClose: () => void;
  onOpenProject: (id: string) => void;
  onNewProject: () => void;
  onDuplicateProject: (record: SavedProjectRecord) => void;
  onExportCurrentProject: () => void;
  onImportProjectFile: (file: File) => void;
  onNotify: (msg: string) => void;
}

export function ProjectManagerModal({
  activeProjectId,
  onClose,
  onOpenProject,
  onNewProject,
  onDuplicateProject,
  onExportCurrentProject,
  onImportProjectFile,
  onNotify,
}: ProjectManagerModalProps) {
  const [records, setRecords] = useState<SavedProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const refresh = async () => {
    setLoading(true);
    const list = await listProjectRecords();
    setRecords(list);
    setLoading(false);
  };

  useEffect(() => {
    refresh();
  }, []);

  const handleDelete = async (id: string) => {
    if (id === activeProjectId && records.length <= 1) {
      onNotify("Create another project before deleting this one");
      return;
    }
    await deleteProjectRecord(id);
    onNotify("Deleted project from browser library");
    refresh();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[82vh] bg-[#181b20] border border-[#2f3640] rounded-lg shadow-2xl flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-[#262b33] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-[#2dd4bf]" />
            <h2 className="font-display font-semibold text-[14px] text-white">Projects Library</h2>
            <span className="text-[11px] text-[#7d8794]">· Saved locally with media</span>
          </div>
          <button onClick={onClose} className="p-1 text-[#8b949e] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 bg-[#14171a] border-b border-[#242a33] flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              onNewProject();
              onClose();
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#14b8a6] hover:bg-[#0d9488] text-[#091211] text-[12px] font-semibold cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            New Project
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#232830] hover:bg-[#2d343f] text-[12px] text-[#e6eaee] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import .json
          </button>
          <button
            onClick={onExportCurrentProject}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#232830] hover:bg-[#2d343f] text-[12px] text-[#e6eaee] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#2dd4bf]" />
            Export Current
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                onImportProjectFile(f);
                onClose();
              }
              e.target.value = "";
            }}
          />
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2 nle-scroll">
          {loading ? (
            <div className="py-10 text-center text-[12px] text-[#7d8794]">Loading saved projects...</div>
          ) : records.length === 0 ? (
            <div className="py-10 text-center text-[12px] text-[#7d8794]">
              No saved projects yet. Your edits auto-save directly to IndexedDB.
            </div>
          ) : (
            records.map((rec) => {
              const isActive = rec.id === activeProjectId;
              return (
                <div
                  key={rec.id}
                  onClick={() => {
                    onOpenProject(rec.id);
                    onClose();
                  }}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-md border transition-colors cursor-pointer ${
                    isActive
                      ? "bg-[#14b8a6]/12 border-[#14b8a6]/60"
                      : "bg-[#13161a] border-[#262b33] hover:border-[#3c4552]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-medium text-white truncate">{rec.name}</span>
                      {isActive && (
                        <span className="text-[10px] font-medium text-[#2dd4bf]">Active</span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#7d8794] font-mono tabular-nums mt-0.5">
                      {rec.aspectRatio} · {rec.clipCount} clips · {formatTimecode(rec.duration, false)} ·{" "}
                      {new Date(rec.updatedAt).toLocaleString([], {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDuplicateProject(rec);
                        refresh();
                      }}
                      title="Duplicate project"
                      className="p-1.5 rounded hover:bg-[#252b34] text-[#9ca6b3] hover:text-white cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(rec.id);
                      }}
                      title="Delete project"
                      className="p-1.5 rounded hover:bg-rose-600/25 text-[#9ca6b3] hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
