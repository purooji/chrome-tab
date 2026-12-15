import type { LucideIcon } from "lucide-react";
import type { Tone } from "./types";

const iconClass: Record<Tone, string> = {
  brand: "bg-brand-soft text-brand",
  danger: "bg-danger-soft text-danger",
  warning: "bg-warning-soft text-warning",
};

type StatCardProps = {
  tone: Tone;
  icon: LucideIcon;
  count: number;
  label: string;
  note: string;
};

export function StatCard({ tone, icon: Icon, count, label, note }: StatCardProps) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-white px-4 py-3">
      <span
        aria-hidden="true"
        className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${iconClass[tone]}`}
      >
        <Icon size={16} />
      </span>
      <div>
        <p className="flex items-baseline gap-2.5 text-ink">
          <span className="text-[28px] leading-8 font-bold">{count}</span>
          <span className="text-[13px] font-bold">{label}</span>
        </p>
        <p className="text-xs text-muted">{note}</p>
      </div>
    </div>
  );
}
