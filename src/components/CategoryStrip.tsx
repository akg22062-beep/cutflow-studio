import {
  FolderOpen,
  Film,
  Music,
  Type,
  ArrowLeftRight,
  Sparkles,
  SlidersHorizontal,
  Sticker,
  LayoutTemplate,
} from "lucide-react";
import { CategoryTab } from "../types/editor";

interface CategoryStripProps {
  activeTab: CategoryTab;
  onChange: (tab: CategoryTab) => void;
}

const TABS: Array<{ id: CategoryTab; label: string; icon: typeof FolderOpen }> = [
  { id: "media", label: "Media", icon: FolderOpen },
  { id: "stock", label: "Stock Media", icon: Film },
  { id: "audio", label: "Audio", icon: Music },
  { id: "titles", label: "Titles", icon: Type },
  { id: "transitions", label: "Transitions", icon: ArrowLeftRight },
  { id: "effects", label: "Effects", icon: Sparkles },
  { id: "filters", label: "Filters", icon: SlidersHorizontal },
  { id: "stickers", label: "Stickers", icon: Sticker },
  { id: "templates", label: "Templates", icon: LayoutTemplate },
];

export function CategoryStrip({ activeTab, onChange }: CategoryStripProps) {
  return (
    <div className="h-[52px] bg-[#16191d] border-b border-[#262b33] flex items-center px-2 gap-1 overflow-x-auto nle-scroll shrink-0">
      {TABS.map(({ id, label, icon: Icon }) => {
        const isActive = activeTab === id;
        return (
          <button
            key={id}
            onClick={() => onChange(id)}
            className={`relative flex flex-col items-center justify-center gap-0.5 px-3.5 h-[44px] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isActive
                ? "text-[#2dd4bf] bg-[#14b8a6]/10"
                : "text-[#9ca6b3] hover:text-[#e6eaee] hover:bg-[#21252b]"
            }`}
          >
            <Icon className="w-[17px] h-[17px]" strokeWidth={isActive ? 2.2 : 1.8} />
            <span className="text-[11px] font-medium leading-none">{label}</span>
            {isActive && (
              <span className="absolute bottom-0 left-3 right-3 h-[2px] bg-[#14b8a6] rounded-t" />
            )}
          </button>
        );
      })}
    </div>
  );
}
