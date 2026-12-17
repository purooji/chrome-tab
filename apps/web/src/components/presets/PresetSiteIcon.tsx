import { Globe } from "lucide-react";

/** 登録済みタブの行に出すサイトアイコン（白背景＋枠線） */
export function PresetSiteIcon() {
  return (
    <span
      aria-hidden="true"
      className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-white text-brand"
    >
      <Globe size={14} />
    </span>
  );
}
