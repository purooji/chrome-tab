import { GripVertical, X } from "lucide-react";
import { PresetSiteIcon } from "./PresetSiteIcon";
import type { PresetTabMock } from "./types";

/** 登録済みタブの1行。並び替え・削除の動作は #5 / Phase 2 でつなぐ */
export function PresetTabRow({ tab }: { tab: PresetTabMock }) {
  return (
    <li className="flex items-center gap-3 rounded-lg bg-canvas px-3 py-2.5">
      <GripVertical size={16} aria-hidden="true" className="shrink-0 text-muted" />
      <PresetSiteIcon kind={tab.icon} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">{tab.title}</p>
        <p className="truncate text-xs text-muted">{tab.url}</p>
      </div>
      <span className="flex-1 truncate rounded-full bg-white px-3 py-1 text-xs text-muted">
        {tab.tag}
      </span>
      <button
        type="button"
        aria-label={`${tab.title}を削除`}
        className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted"
      >
        <X size={16} aria-hidden="true" />
      </button>
    </li>
  );
}
