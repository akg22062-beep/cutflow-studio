import { useState } from "react";
import { Check, Palette, RotateCcw } from "lucide-react";
import { LutPresetId, TimelineClip } from "../types/editor";
import { LUT_PRESETS } from "../data/presets";
import { ScenePreviewThumb } from "./ScenePreviewThumb";

interface LutPanelProps {
  clip: TimelineClip;
  onUpdateClip: (id: string, patch: Partial<TimelineClip>) => void;
  onApplyLutToAll?: (lut: LutPresetId, intensity: number) => void;
}

type CategoryFilter = "All" | "Cinema" | "Moody" | "Stylized";

export function LutPanel({ clip, onUpdateClip, onApplyLutToAll }: LutPanelProps) {
  const [cat, setCat] = useState<CategoryFilter>("All");
  const activeLut: LutPresetId = clip.lut || "none";
  const intensity = clip.lutIntensity ?? 100;
  const previewTheme = clip.sceneTheme || "castle-trails";

  const visible = LUT_PRESETS.filter((p) => cat === "All" || p.category === cat);

  return (
    <div className="space-y-2.5 pt-2.5 border-t border-[#242a33]">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Palette className="w-3.5 h-3.5 text-[#2dd4bf] shrink-0" />
          <span className="text-[11px] font-semibold text-[#e6eaee] truncate">
            Cinema Color LUTs
          </span>
        </div>
        {activeLut !== "none" && (
          <button
            onClick={() => onUpdateClip(clip.id, { lut: "none", lutIntensity: 100 })}
            title="Reset LUT"
            className="p-1 rounded text-[#8b949e] hover:text-white hover:bg-[#242a33] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Category tabs */}
      <div className="flex items-center gap-1 bg-[#13161a] p-0.5 rounded border border-[#242a33]">
        {(["All", "Cinema", "Moody", "Stylized"] as CategoryFilter[]).map((c) => (
          <button
            key={c}
            onClick={() => setCat(c)}
            className={`flex-1 py-1 text-[10px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              cat === c
                ? "bg-[#242a33] text-[#2dd4bf]"
                : "text-[#8b949e] hover:text-[#dce2e8]"
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {/* Swatch grid */}
      <div className="grid grid-cols-2 gap-1.5 max-h-[250px] overflow-y-auto nle-scroll pr-0.5">
        {visible.map((preset) => {
          const isSelected = activeLut === preset.id;
          return (
            <button
              key={preset.id}
              onClick={() =>
                onUpdateClip(clip.id, {
                  lut: preset.id,
                  lutIntensity: preset.id === "none" ? 100 : intensity || 100,
                })
              }
              className={`group text-left rounded overflow-hidden border transition-colors cursor-pointer bg-[#121518] ${
                isSelected
                  ? "border-[#14b8a6] ring-1 ring-[#14b8a6]/60"
                  : "border-[#272d36] hover:border-[#3f4957]"
              }`}
            >
              <div className="relative aspect-[16/9] overflow-hidden bg-black">
                <ScenePreviewThumb
                  theme={previewTheme}
                  lut={preset.id}
                  lutIntensity={isSelected ? intensity : 100}
                  width={120}
                  height={68}
                />
                {isSelected && (
                  <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#14b8a6] text-[#091211] flex items-center justify-center shadow">
                    <Check className="w-2.5 h-2.5" strokeWidth={3} />
                  </span>
                )}
              </div>
              <div className="px-1.5 py-1 flex items-center justify-between gap-1">
                <span className="text-[10px] font-medium text-[#dce2e8] truncate">
                  {preset.name}
                </span>
                <span className="flex items-center gap-[2px] shrink-0" aria-hidden="true">
                  {preset.swatches.map((hex, i) => (
                    <span
                      key={i}
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Intensity + Apply All */}
      {activeLut !== "none" && (
        <div className="space-y-2 pt-1">
          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#8b949e]">LUT Intensity</span>
              <span className="font-mono tabular-nums text-[#dce2e8]">{intensity}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={intensity}
              onChange={(e) =>
                onUpdateClip(clip.id, { lutIntensity: Number(e.target.value) })
              }
              className="nle-slider w-full"
            />
          </div>
          {onApplyLutToAll && (
            <button
              onClick={() => onApplyLutToAll(activeLut, intensity)}
              className="w-full py-1.5 rounded bg-[#20262f] hover:bg-[#14b8a6]/20 border border-[#2f3845] hover:border-[#14b8a6]/50 text-[11px] font-medium text-[#2dd4bf] transition-colors cursor-pointer"
            >
              Apply Look to All Video Clips
            </button>
          )}
        </div>
      )}
    </div>
  );
}
