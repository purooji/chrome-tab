import { AppWindow, Clock, Copy, type LucideIcon } from "lucide-react";
import type { PageId } from "../../hooks/useCurrentPage";

export type OrganizeView = "open" | "duplicates" | "unused";

type StatTabsProps = {
  view: OrganizeView;
  counts: { open: number; duplicates: number; unused: number };
};

const items: {
  view: OrganizeView;
  page: PageId;
  icon: LucideIcon;
  label: string;
  iconClass: string;
  note: (count: number) => string;
}[] = [
  {
    view: "open",
    page: "organize/open",
    icon: AppWindow,
    label: "開いているタブ",
    iconClass: "bg-brand-soft text-brand",
    note: () => "検索・守る・似たタブを並べる",
  },
  {
    view: "duplicates",
    page: "organize/duplicates",
    icon: Copy,
    label: "重複しているタブ",
    iconClass: "bg-danger-soft text-danger",
    note: (count) => (count > 0 ? "同じページが開いています" : "重複はありません"),
  },
  {
    view: "unused",
    page: "organize/unused",
    icon: Clock,
    label: "見ていないタブ",
    iconClass: "bg-warning-soft text-warning",
    note: () => "7日以上見ていない",
  },
];

/** 上の3つのカード。押すと下の中身が切り替わる（URLも変わる） */
export function StatTabs({ view, counts }: StatTabsProps) {
  return (
    <nav aria-label="タブの整理の切り替え" className="grid grid-cols-3 gap-3">
      {items.map((item) => {
        const isCurrent = item.view === view;
        const count = counts[item.view];
        const Icon = item.icon;
        return (
          <a
            key={item.view}
            href={`#${item.page}`}
            aria-current={isCurrent ? "page" : undefined}
            className={`relative flex items-center gap-3.5 rounded-2xl border-2 bg-white px-4 py-3.5 ${
              isCurrent
                ? "border-brand after:absolute after:-bottom-2 after:left-1/2 after:size-3.5 after:-translate-x-1/2 after:rotate-45 after:border-r-2 after:border-b-2 after:border-brand after:bg-white"
                : "border-transparent outline outline-line hover:outline-brand-line"
            }`}
          >
            <span
              aria-hidden="true"
              className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${item.iconClass}`}
            >
              <Icon size={20} />
            </span>
            <span className="min-w-0">
              <span className="flex items-baseline gap-2 text-ink">
                <span className="text-[30px] leading-9 font-bold">{count}</span>
                <span className="text-sm font-bold">{item.label}</span>
              </span>
              <span className="block truncate text-[13px] text-muted">{item.note(count)}</span>
            </span>
          </a>
        );
      })}
    </nav>
  );
}
