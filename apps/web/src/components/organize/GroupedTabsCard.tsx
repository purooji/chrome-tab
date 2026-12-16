import { ArrowUpDown, Check, ChevronDown, Layers, Search } from "lucide-react";
import { CardHeader } from "./CardHeader";
import { TabGroupList } from "./TabGroupList";
import type { TabGroup } from "./types";

type GroupedTabsCardProps = {
  groups: TabGroup[];
};

/** 整理後のタブ一覧。検索・絞り込み・選択の動作は #6, #7 でつなぐ */
export function GroupedTabsCard({ groups }: GroupedTabsCardProps) {
  const tabs = groups.flatMap((group) => group.tabs);
  const selectedCount = tabs.filter((tab) => tab.selected).length;

  return (
    <section className="flex flex-col gap-2.5 rounded-xl border border-line bg-white px-4 py-3.5">
      <CardHeader
        icon={Layers}
        iconClass="bg-brand-soft text-brand"
        title="似たタブをまとめる"
        description="同じドメインのタブをグループにして並べます。"
      >
        <span className="flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-[11px] text-brand">
          <Check size={12} aria-hidden="true" />
          4件をまとめました
        </span>
        <button type="button" disabled className="h-9 rounded-lg bg-line px-3.5 text-muted">
          4件をまとめる
        </button>
      </CardHeader>

      <div className="flex items-center gap-2.5 text-[11px] font-bold">
        <label className="flex h-9.5 min-w-0 flex-1 items-center gap-2 rounded-lg border border-line px-3 text-muted">
          <Search size={14} aria-hidden="true" />
          <input
            type="search"
            aria-label="タイトル・URL・ドメインを検索"
            placeholder="タイトル・URL・ドメインを検索"
            className="min-w-0 flex-1 text-xs font-normal text-ink outline-none placeholder:text-muted"
          />
        </label>
        <div className="flex shrink-0 gap-1.5">
          <button
            type="button"
            aria-pressed="true"
            className="rounded-full bg-brand-soft px-2.5 py-1 text-brand"
          >
            すべて {tabs.length}
          </button>
          {["重複", "未使用"].map((label) => (
            <button
              key={label}
              type="button"
              aria-pressed="false"
              className="rounded-full border border-line px-2.5 py-1 text-muted"
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="flex h-9.5 shrink-0 items-center gap-2 rounded-lg border border-line px-3 text-xs text-ink"
        >
          <ArrowUpDown size={13} aria-hidden="true" />
          最終アクセス順
          <ChevronDown size={13} aria-hidden="true" />
        </button>
      </div>

      <div className="flex h-12 items-center justify-between rounded-lg border border-brand-line bg-brand-soft px-3 text-xs font-bold">
        <p className="text-brand-dark">選択中 {selectedCount}件</p>
        <button
          type="button"
          className="h-8 rounded-lg border border-danger-line bg-white px-3 text-danger"
        >
          選択したタブを閉じる
        </button>
      </div>

      {groups.map((group) => (
        <TabGroupList key={group.domain} {...group} />
      ))}
    </section>
  );
}
