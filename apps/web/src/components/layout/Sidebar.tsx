import {
  CircleQuestionMark,
  Layers,
  LayoutGrid,
  type LucideIcon,
  SlidersHorizontal,
} from "lucide-react";
import type { PageId } from "../../hooks/useCurrentPage";
import { useOrganizeState } from "../organize/store";
import { countTabs } from "../organize/tabs";

type BadgeTone = "neutral" | "danger" | "warning";

type SubItem = {
  label: string;
  page: PageId;
  count?: number;
  tone?: BadgeTone;
};

type NavItem = {
  label: string;
  icon: LucideIcon;
  /** 項目を押したときに開くページ（サブ項目があるときは先頭のサブページ） */
  page: PageId;
  /** このページの仲間かどうかの判定に使う（例："organize" → organize/○○） */
  section: string;
  /** 別のページを見ているときに項目の横に出す件数 */
  badge?: number;
  children?: SubItem[];
};

type TabCounts = ReturnType<typeof countTabs>;

function buildNavItems(tabCounts: TabCounts): NavItem[] {
  return [
    {
      label: "プリセット",
      icon: LayoutGrid,
      page: "presets",
      section: "presets",
      children: [
        { label: "プリセット一覧", page: "presets" },
        { label: "並び順を変更", page: "presets/order" },
      ],
    },
    {
      label: "タブの整理",
      icon: Layers,
      page: "organize/open",
      section: "organize",
      badge: tabCounts.duplicates + tabCounts.unused,
      children: [
        { label: "開いているタブ", page: "organize/open", count: tabCounts.open, tone: "neutral" },
        {
          label: "重複しているタブ",
          page: "organize/duplicates",
          count: tabCounts.duplicates,
          tone: "danger",
        },
        {
          label: "見ていないタブ",
          page: "organize/unused",
          count: tabCounts.unused,
          tone: "warning",
        },
      ],
    },
    { label: "一般設定", icon: SlidersHorizontal, page: "settings", section: "settings" },
  ];
}

const badgeClass: Record<BadgeTone, string> = {
  neutral: "text-muted",
  danger: "rounded-full bg-danger-soft px-2 text-danger",
  warning: "rounded-full bg-warning-soft px-2 text-warning",
};

function sectionOf(page: PageId): string {
  return page.split("/")[0] ?? page;
}

type MainLinkProps = {
  label: string;
  icon: LucideIcon;
  page: PageId;
  isActive: boolean;
  isCurrent: boolean;
  badge?: number;
};

function MainLink({ label, icon: Icon, page, isActive, isCurrent, badge }: MainLinkProps) {
  return (
    <a
      href={`#${page}`}
      aria-current={isCurrent ? "page" : undefined}
      className={`relative flex h-11 items-center gap-3 rounded-lg px-3.5 text-[15px] ${
        isActive
          ? "bg-brand-soft font-bold text-brand-dark before:absolute before:inset-y-2.5 before:left-0 before:w-1 before:rounded-full before:bg-brand"
          : "text-ink hover:bg-canvas"
      }`}
    >
      <Icon size={19} aria-hidden="true" className={isActive ? "text-brand" : "text-muted"} />
      {label}
      {badge ? (
        <span className="ml-auto rounded-full bg-danger-soft px-2 text-xs font-bold text-danger">
          {badge}
        </span>
      ) : null}
    </a>
  );
}

type SidebarProps = {
  currentPage: PageId;
};

export function Sidebar({ currentPage }: SidebarProps) {
  const currentSection = sectionOf(currentPage);
  // 件数はタブの整理と同じ状態から数える（ページで閉じると、ここの数も変わる）
  const { tabs, loadedAt, unusedTabDays, protectedTabIds, protectedSites } = useOrganizeState();
  const navItems = buildNavItems(
    countTabs(tabs, loadedAt, unusedTabDays, { tabIds: protectedTabIds, sites: protectedSites }),
  );

  return (
    <aside className="flex w-62.5 shrink-0 flex-col border-r border-line bg-sidebar px-3 pt-5 pb-5">
      <nav aria-label="メニュー">
        <ul className="flex flex-col gap-1">
          {navItems.map((item) => {
            const isActive = item.section === currentSection;
            return (
              <li key={item.label}>
                <MainLink
                  label={item.label}
                  icon={item.icon}
                  page={item.page}
                  isActive={isActive}
                  isCurrent={!item.children && item.page === currentPage}
                  badge={isActive ? undefined : item.badge}
                />
                {item.children ? (
                  <ul className="mt-0.5 mb-1.5 ml-5.5 flex flex-col gap-0.5 border-l-2 border-line pl-2.5">
                    {item.children.map((child) => {
                      const isCurrent = child.page === currentPage;
                      return (
                        <li key={child.page}>
                          <a
                            href={`#${child.page}`}
                            aria-current={isCurrent ? "page" : undefined}
                            className={`flex h-9 items-center gap-2 rounded-md px-2.5 text-sm whitespace-nowrap ${
                              isCurrent
                                ? "bg-brand-soft font-bold text-brand-dark"
                                : "text-ink hover:bg-canvas"
                            }`}
                          >
                            {child.label}
                            {/* 重複・見ていないタブが0件のときは、赤や黄色の0を出さない */}
                            {child.count !== undefined &&
                            (child.count > 0 || child.tone === "neutral") ? (
                              <span
                                className={`ml-auto text-xs font-bold ${badgeClass[child.tone ?? "neutral"]}`}
                              >
                                {child.count}
                              </span>
                            ) : null}
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-auto border-t border-line pt-2">
        <MainLink
          label="使い方"
          icon={CircleQuestionMark}
          page="help"
          isActive={currentPage === "help"}
          isCurrent={currentPage === "help"}
        />
      </div>
    </aside>
  );
}
