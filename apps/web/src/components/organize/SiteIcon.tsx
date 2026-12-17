import { Ellipsis, FileText, Globe, type LucideIcon, MonitorCheck } from "lucide-react";
import type { SiteKind } from "./types";

const icons: Record<SiteKind, { icon: LucideIcon; className: string }> = {
  doc: { icon: FileText, className: "bg-doc-soft text-doc" },
  class: { icon: MonitorCheck, className: "bg-brand-soft text-brand" },
  web: { icon: Globe, className: "bg-web-soft text-web" },
  more: { icon: Ellipsis, className: "bg-line text-muted" },
};

export function SiteIcon({ kind }: { kind: SiteKind }) {
  const { icon: Icon, className } = icons[kind];
  return (
    <span
      aria-hidden="true"
      className={`flex size-6 shrink-0 items-center justify-center rounded-md ${className}`}
    >
      <Icon size={13} />
    </span>
  );
}
