import { type LucideIcon, Plus, X } from "lucide-react";
import { CardHeader } from "./CardHeader";
import { SiteIcon } from "./SiteIcon";
import type { PreviewItem, Tone } from "./types";

const tones: Record<Tone, { card: string; soft: string; button: string }> = {
  brand: { card: "border-line", soft: "bg-brand-soft text-brand", button: "bg-brand" },
  danger: { card: "border-danger-line", soft: "bg-danger-soft text-danger", button: "bg-danger" },
  warning: { card: "border-line", soft: "bg-warning-soft text-warning", button: "bg-warning" },
};

const itemActions = {
  exclude: { icon: X, label: "対象から外す", className: "border-line bg-white text-muted" },
  add: {
    icon: Plus,
    label: "対象に加える",
    className: "border-brand-soft bg-brand-soft text-brand",
  },
};

type CleanupCardProps = {
  tone: Tone;
  icon: LucideIcon;
  title: string;
  description: string;
  badge: string;
  actionLabel: string;
  items: PreviewItem[];
  itemAction: keyof typeof itemActions;
  onAction: () => void;
};

/** 「重複タブを削除」などのカード。ボタンの動作は #6, #7 でつなぐ */
export function CleanupCard({
  tone,
  icon,
  title,
  description,
  badge,
  actionLabel,
  items,
  itemAction,
  onAction,
}: CleanupCardProps) {
  const style = tones[tone];
  const {
    icon: ActionIcon,
    label: itemActionLabel,
    className: itemClass,
  } = itemActions[itemAction];

  return (
    <section className={`rounded-xl border bg-white px-4 py-3.5 ${style.card}`}>
      <CardHeader icon={icon} iconClass={style.soft} title={title} description={description}>
        <span className={`rounded-full px-2.5 py-1 text-[11px] ${style.soft}`}>{badge}</span>
        <button
          type="button"
          onClick={onAction}
          className={`h-9 rounded-lg px-3.5 text-white ${style.button}`}
        >
          {actionLabel}
        </button>
        <button
          type="button"
          className="h-9 rounded-lg border border-line bg-white px-3.5 text-ink"
        >
          プレビューを確認
        </button>
      </CardHeader>

      <div className="mt-3 overflow-hidden rounded-lg border border-line bg-sidebar">
        <h3 className="bg-canvas px-3 py-1.5 text-[11px] font-bold text-muted">対象のプレビュー</h3>
        <ul>
          {items.map(({ id, kind, title: itemTitle, domain }) => (
            <li
              key={id}
              className="flex h-9 items-center gap-2.5 border-t border-line px-3 text-xs"
            >
              <SiteIcon kind={kind} />
              <span className="min-w-0 flex-1 truncate font-medium text-ink">{itemTitle}</span>
              <span className="w-52 shrink-0 truncate text-muted">{domain}</span>
              <button
                type="button"
                aria-label={`${itemTitle}を${itemActionLabel}`}
                className={`flex size-6 shrink-0 items-center justify-center rounded-md border ${itemClass}`}
              >
                <ActionIcon size={13} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
