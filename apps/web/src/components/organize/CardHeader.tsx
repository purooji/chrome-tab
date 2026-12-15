import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type CardHeaderProps = {
  icon: LucideIcon;
  iconClass: string;
  title: string;
  description: string;
  /** 右側に並べるバッジやボタン */
  children: ReactNode;
};

export function CardHeader({
  icon: Icon,
  iconClass,
  title,
  description,
  children,
}: CardHeaderProps) {
  return (
    <div className="flex items-center gap-2.5">
      <span
        aria-hidden="true"
        className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${iconClass}`}
      >
        <Icon size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-[17px] leading-6 font-bold text-ink">{title}</h2>
        <p className="text-xs text-muted">{description}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2 text-xs font-bold">{children}</div>
    </div>
  );
}
