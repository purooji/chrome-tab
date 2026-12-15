import { ChevronDown } from "lucide-react";
import { SiteIcon } from "./SiteIcon";
import type { TabGroup, TabItem } from "./types";

const badgeClass = "rounded-full px-2.5 py-1 text-[11px] font-bold";

function TabRow({ tab }: { tab: TabItem }) {
  return (
    <li
      className={`flex items-center gap-2.5 border-t border-line px-3.5 py-2 ${
        tab.selected ? "bg-brand-soft/60" : "bg-white"
      }`}
    >
      <input
        type="checkbox"
        checked={tab.selected ?? false}
        readOnly
        aria-label={`${tab.title}を選択`}
        className="size-4 shrink-0 accent-brand"
      />
      <SiteIcon kind={tab.kind} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-bold text-ink">{tab.title}</p>
        <p className="truncate text-[11px] text-muted">{tab.url}</p>
      </div>
      <p className="w-44 shrink-0 text-[11px] text-muted">
        最終 {tab.lastAccess}／開いて{tab.openDays}日
      </p>
      <div className="flex w-32 shrink-0 justify-end">
        {tab.duplicated && <span className={`${badgeClass} bg-danger-soft text-danger`}>重複</span>}
        {tab.unusedDays && (
          <span className={`${badgeClass} bg-warning-soft text-warning`}>
            {tab.unusedDays}日触っていない
          </span>
        )}
      </div>
    </li>
  );
}

/** ドメインごとにまとめたタブの一覧 */
export function TabGroupList({ domain, tabs }: TabGroup) {
  return (
    <section className="overflow-hidden rounded-lg border border-line">
      <div className="flex h-12 items-center gap-2.5 bg-canvas px-3.5">
        <ChevronDown size={14} aria-hidden="true" className="text-muted" />
        <h3 className="text-[13px] font-bold text-ink">{domain}</h3>
        <span className="rounded-full bg-line px-2.5 py-0.5 text-[11px] text-muted">
          {tabs.length}件
        </span>
        <button
          type="button"
          className="ml-auto h-8 rounded-lg border border-line bg-white px-3 text-xs font-bold text-ink"
        >
          すべて選択
        </button>
      </div>
      <ul>
        {tabs.map((tab) => (
          <TabRow key={tab.id} tab={tab} />
        ))}
      </ul>
    </section>
  );
}
