import { Check, Undo2 } from "lucide-react";

type DoneBannerProps = {
  message: string;
  onUndo: () => void;
};

export function DoneBanner({ message, onUndo }: DoneBannerProps) {
  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-xl border border-brand-line bg-brand-soft px-4 py-3.5"
    >
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-line text-brand"
      >
        <Check size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-bold text-brand-dark">整理が完了しました</p>
        <p className="text-xs text-muted">{message}</p>
      </div>
      <button
        type="button"
        onClick={onUndo}
        className="flex h-9 items-center gap-2 rounded-lg border border-line bg-white px-3.5 text-xs font-bold text-ink"
      >
        <Undo2 size={14} aria-hidden="true" />
        元に戻す
      </button>
    </div>
  );
}
