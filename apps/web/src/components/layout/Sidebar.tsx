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

export type PageId = "presets" | "organize" | "search" | "general";

type NavItem = {
  id: PageId;
  label: string;
  icon: LucideIcon;
  disabled?: boolean;
};

const navItems: NavItem[] = [
  { id: "presets", label: "プリセット", icon: LayoutGrid },
  { id: "organize", label: "タブの整理", icon: Layers },
  { id: "search", label: "検索と除外", icon: Search, disabled: true },
  { id: "general", label: "一般設定", icon: SlidersVertical, disabled: true },
];

type SidebarProps = {
  currentPage: PageId;
};

export function Sidebar({ currentPage }: SidebarProps) {
  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-line bg-sidebar px-4 pt-7 pb-6">
      <p className="px-3.5 text-xs font-medium text-muted">ワークスペース</p>

      <nav aria-label="ワークスペース" className="mt-4">
        <ul className="flex flex-col gap-1">
          {navItems.map(({ id, label, icon: Icon, disabled }) => {
            const isCurrent = id === currentPage;
            return (
              <li key={id}>
                <button
                  type="button"
                  disabled={disabled}
                  aria-current={isCurrent ? "page" : undefined}
                  className={`flex h-10.5 w-full items-center gap-2.5 rounded-lg px-3.5 text-[13px] disabled:cursor-not-allowed disabled:opacity-50 ${
                    isCurrent ? "bg-brand-soft font-bold text-brand-dark" : "text-muted"
                  }`}
                >
                  <Icon size={16} aria-hidden="true" />
                  {label}
                  {isCurrent && <ChevronRight size={14} aria-hidden="true" className="ml-auto" />}
                </button>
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
