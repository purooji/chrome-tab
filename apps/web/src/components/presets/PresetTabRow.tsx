import { GripVertical, X } from "lucide-react";
import { PresetSiteIcon } from "./PresetSiteIcon";

type PresetTabRowProps = {
  url: string;
  onRemove: () => void;
};

/** 登録済みタブの1行。並び替えはPhase 2でつなぐ */
export function PresetTabRow({ url, onRemove }: PresetTabRowProps) {
  return (
    <li className="flex items-center gap-3 rounded-lg bg-canvas px-3 py-2.5">
      <GripVertical size={16} aria-hidden="true" className="shrink-0 text-muted" />
      <PresetSiteIcon />
      <p className="min-w-0 flex-1 truncate text-sm text-ink">{url}</p>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`${url}を削除`}
        className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted"
      >
        <X size={16} aria-hidden="true" />
      </button>
    </li>
  );
}
