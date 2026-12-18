import { ArrowUpRight, ChevronDown, Layers, Search, Shield, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { PresetSiteIcon } from "../presets/PresetSiteIcon";
import { hostOf } from "../presets/site";
import { filterTabs, formatLastViewed, groupBySite, protectableSiteOf, sortByRecent } from "./tabs";
import type { OpenTab } from "./types";

/** サイトごとの表示で、最初に出すサイトの数（残りはたたむ） */
const COLLAPSED_SITES = 3;

type OpenTabsPanelProps = {
  tabs: OpenTab[];
  protectedSites: string[];
  now: number;
  /** 拡張機能に頼んでいる間（「守る」を押せない） */
  busy: boolean;
  /** 「守る」を押したとき。そのタブのサイトを、いつも守るサイトに保存する（#104） */
  onProtectSite: (host: string) => void;
  onSortSimilar: () => void;
  /** 「開く」を押したとき。そのタブに切り替える */
  onOpen: (tab: OpenTab) => void;
};

type RowProps = {
  tab: OpenTab;
  now: number;
  protectedBySite: boolean;
  busy: boolean;
  onProtectSite: (host: string) => void;
  onOpen: () => void;
};

function TabRow({ tab, now, protectedBySite, busy, onProtectSite, onOpen }: RowProps) {
  const host = hostOf(tab.url);
  // 守れるのは http / https のページだけ（chrome:// や file:// などは、いつも守るサイトに入れられない）
  const site = protectableSiteOf(tab.url);
  return (
    <li
      className={`flex min-h-15 items-center gap-3 border-t border-line px-4 py-2 ${
        protectedBySite ? "bg-brand-soft/40" : "bg-white"
      }`}
    >
      <PresetSiteIcon host={host} faviconUrl={tab.favIconUrl} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-ink">{tab.title}</p>
        <p className="truncate text-[13px] text-muted">{tab.url.replace(/^https?:\/\//, "")}</p>
      </div>
      <p className="shrink-0 text-[13px] text-muted">{formatLastViewed(tab.lastViewedAt, now)}</p>
      <button
        type="button"
        onClick={() => {
          if (site) onProtectSite(site);
        }}
        disabled={protectedBySite || !site || busy}
        aria-pressed={protectedBySite}
        aria-label={`${tab.title}のサイトを、いつも守るサイトにする`}
        title={
          protectedBySite
            ? "いつも守るサイトのタブです。やめるときは「いつも守るサイト」の一覧で × を押します"
            : site
              ? `${site} を、いつも守るサイトにします`
              : "このタブは守れません（http / https のページだけ守れます）"
        }
        className={`flex h-8.5 w-30 shrink-0 items-center justify-center gap-1.5 rounded-lg border text-[13px] font-bold ${
          protectedBySite
            ? "border-brand-line bg-brand-soft text-brand-dark"
            : "border-line bg-white text-ink hover:bg-canvas disabled:opacity-50"
        } disabled:cursor-default`}
      >
        {protectedBySite ? (
          <ShieldCheck size={15} aria-hidden="true" />
        ) : (
          <Shield size={15} aria-hidden="true" />
        )}
        {protectedBySite ? "守っています" : "守る"}
      </button>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${tab.title}を開く`}
        className="flex h-8.5 shrink-0 items-center gap-1 rounded-lg border border-line bg-white px-3 text-[13px] font-bold text-ink hover:bg-canvas"
      >
        <ArrowUpRight size={15} aria-hidden="true" />
        開く
      </button>
    </li>
  );
}

/** 「開いているタブ」の中身。検索・並べ方の切り替え・守る・似たタブを並べる */
export function OpenTabsPanel({
  tabs,
  protectedSites,
  now,
  busy,
  onProtectSite,
  onSortSimilar,
  onOpen,
}: OpenTabsPanelProps) {
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"site" | "recent">("site");
  const [expanded, setExpanded] = useState(false);

  const visibleTabs = filterTabs(tabs, query);
  const isSearching = query.trim() !== "";

  const renderRow = (tab: OpenTab) => (
    <TabRow
      key={tab.id}
      tab={tab}
      now={now}
      protectedBySite={protectedSites.includes(hostOf(tab.url))}
      busy={busy}
      onProtectSite={onProtectSite}
      onOpen={() => onOpen(tab)}
    />
  );

  const siteGroups = groupBySite(visibleTabs);
  const shownGroups = isSearching || expanded ? siteGroups : siteGroups.slice(0, COLLAPSED_SITES);
  const hiddenGroups = siteGroups.slice(shownGroups.length);
  const hiddenTabCount = hiddenGroups.reduce((sum, group) => sum + group.tabs.length, 0);
  const canCollapse = !isSearching && siteGroups.length > COLLAPSED_SITES;

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-5">
      <div className="flex items-center gap-2.5">
        <label className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-[10px] border border-line px-3.5 text-muted focus-within:border-brand">
          <Search size={17} aria-hidden="true" className="shrink-0" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="タイトル・URLで検索"
            aria-label="タイトル・URLで検索"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted"
          />
        </label>
        <fieldset className="flex shrink-0 gap-1.5">
          <legend className="sr-only">並べ方</legend>
          {(
            [
              ["site", "サイトごと"],
              ["recent", "最近見た順"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
              className={`h-10 rounded-full px-4 text-sm font-bold ${
                mode === value
                  ? "bg-ink text-white"
                  : "border border-line bg-white text-ink hover:bg-canvas"
              }`}
            >
              {label}
            </button>
          ))}
        </fieldset>
        <button
          type="button"
          onClick={onSortSimilar}
          className="flex h-11 shrink-0 items-center gap-2 rounded-[10px] bg-brand px-4 text-sm font-bold text-white hover:bg-brand-dark"
        >
          <Layers size={17} aria-hidden="true" />
          似たタブを並べる
        </button>
      </div>

      {visibleTabs.length === 0 ? (
        <p className="rounded-xl border border-line px-4 py-8 text-center text-sm text-muted">
          {isSearching
            ? `「${query.trim()}」に一致するタブはありません`
            : "開いているタブはありません"}
        </p>
      ) : mode === "recent" ? (
        <ul className="overflow-hidden rounded-xl border border-line [&>li:first-child]:border-t-0">
          {sortByRecent(visibleTabs).map(renderRow)}
        </ul>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line">
          {shownGroups.map((group, index) => {
            const siteProtected = protectedSites.includes(group.host);
            return (
              <section key={group.host} aria-label={group.host}>
                <h3
                  className={`flex h-11 items-center gap-2.5 bg-sidebar px-4 text-[15px] font-bold text-ink ${
                    index > 0 ? "border-t border-line" : ""
                  }`}
                >
                  {group.host}
                  <span className="rounded-full bg-canvas px-2 text-xs text-muted">
                    {group.tabs.length}件
                  </span>
                  {siteProtected ? (
                    <span className="flex items-center gap-1 rounded-full bg-brand-soft px-2 text-xs text-brand-dark">
                      <ShieldCheck size={12} aria-hidden="true" />
                      いつも守るサイト
                    </span>
                  ) : null}
                </h3>
                <ul>{group.tabs.map(renderRow)}</ul>
              </section>
            );
          })}
          {canCollapse ? (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-expanded={expanded}
              className="flex h-12 w-full items-center justify-center gap-1.5 border-t border-line bg-sidebar text-sm font-bold text-brand-dark hover:bg-canvas"
            >
              <ChevronDown
                size={16}
                aria-hidden="true"
                className={expanded ? "rotate-180" : undefined}
              />
              {expanded
                ? "たたむ"
                : `ほかのサイト（${hiddenGroups.length}サイト・${hiddenTabCount}件）を表示`}
            </button>
          ) : null}
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {isSearching ? `${visibleTabs.length}件のタブが見つかりました` : ""}
      </p>
    </section>
  );
}
