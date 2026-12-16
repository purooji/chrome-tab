import { CircleDot, type LucideIcon, SquareDot, Triangle } from "lucide-react";
import type { PresetIconKind } from "./types";

const icons: Record<PresetIconKind, LucideIcon> = {
  classroom: CircleDot,
  drive: Triangle,
  portal: SquareDot,
};

/** 登録済みタブの行に出すサイトアイコン（白背景＋枠線） */
export function PresetSiteIcon({ kind }: { kind: PresetIconKind }) {
  const Icon = icons[kind];
  return (
    <span
      aria-hidden="true"
      className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-white text-brand"
    >
      <Icon size={14} />
    </span>
  );
}
