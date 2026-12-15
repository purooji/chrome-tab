import { Check, Plus } from "lucide-react";
import { PresetCard } from "../components/presets/PresetCard";
import { classPreset } from "../mocks/presets";

export function PresetsPage() {
  return (
    <div className="flex flex-col gap-5">
      <PresetCard preset={classPreset} />

      <div className="flex items-center gap-6">
        <span className="text-xs text-muted">変更は自動で保存されます</span>
        <button type="button" className="flex items-center gap-1.5 text-sm font-medium text-ink">
          <Plus size={16} aria-hidden="true" />
          新しいプリセット
        </button>
        <button
          type="button"
          className="ml-auto flex h-10 w-2/5 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-bold text-white"
        >
          <Check size={16} aria-hidden="true" />
          変更を保存
        </button>
      </div>
    </div>
  );
}
