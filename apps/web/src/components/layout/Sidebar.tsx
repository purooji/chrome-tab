import {
  ArrowUpRight,
  ChevronRight,
  CircleQuestionMark,
  Layers,
  LayoutGrid,
  type LucideIcon,
  Search,
  SlidersVertical,
} from "lucide-react";
import type { PageId } from "../../hooks/useCurrentPage";

type NavItem = {
  label: string;
  icon: LucideIcon;
  /** ページがまだない項目は省略する（押せない表示になる） */
  page?: PageId;
};

const navItems: NavItem[] = [
  { label: "プリセット", icon: LayoutGrid, page: "presets" },
  { label: "タブの整理", icon: Layers, page: "organize" },
  { label: "検索と除外", icon: Search },
  { label: "一般設定", icon: SlidersVertical },
];

const itemClass = "flex h-10.5 w-full items-center gap-2.5 rounded-lg px-3.5 text-[13px]";

type SidebarProps = {
  currentPage: PageId;
};

export function Sidebar({ currentPage }: SidebarProps) {
  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-line bg-sidebar px-4 pt-7 pb-6">
      <p className="px-3.5 text-xs font-medium text-muted">ワークスペース</p>

      <nav aria-label="ワークスペース" className="mt-4">
        <ul className="flex flex-col gap-1">
          {navItems.map(({ label, icon: Icon, page }) => {
            const isCurrent = page === currentPage;
            return (
              <li key={label}>
                {page ? (
                  <a
                    href={`#${page}`}
                    aria-current={isCurrent ? "page" : undefined}
                    className={`${itemClass} ${
                      isCurrent
                        ? "bg-brand-soft font-bold text-brand-dark"
                        : "text-muted hover:bg-canvas"
                    }`}
                  >
                    <Icon size={16} aria-hidden="true" />
                    {label}
                    {isCurrent && <ChevronRight size={14} aria-hidden="true" className="ml-auto" />}
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className={`${itemClass} cursor-not-allowed text-muted opacity-50`}
                  >
                    <Icon size={16} aria-hidden="true" />
                    {label}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-auto px-3.5">
        <p className="flex items-center gap-2 text-[13px] font-bold text-ink">
          <CircleQuestionMark size={16} aria-hidden="true" className="text-brand" />
          使い方に迷ったら
        </p>
        <button type="button" className="mt-2 flex items-center gap-1 text-xs text-brand">
          ヘルプを見る
          <ArrowUpRight size={13} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
