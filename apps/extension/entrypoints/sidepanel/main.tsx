import { DEFAULT_VIEW_MINUTES, type ExtensionSettings } from "@tab-tidy/shared";
import { AppWindow, ArrowUpRight, Clock, Copy, RefreshCw, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { browser } from "wxt/browser";
import { SiteIcon } from "../../components/SiteIcon";
import { findDuplicateTabs } from "../../utils/duplicate-tabs";
import { loadSettings } from "../../utils/settings-store";
import {
  closableDuplicates,
  protectedTabIds,
  reloadedProtectedSites,
} from "../../utils/sidepanel-tabs";
import { DEFAULT_UNUSED_TAB_DAYS, findUnusedTabs } from "../../utils/unused-tabs";
import { withViewTimes } from "../../utils/view-time";
import "./style.css";

/**
 * 現在のウィンドウのタブと、一般設定を読む。
 * 一般設定が読めなくてもタブ一覧は返す（settings は null。呼び出し側は表示中の値を使う）
 */
async function loadTabs() {
  const settings = await loadSettings().catch(() => null);
  // ページ本文にはアクセスせず、現在のウィンドウのタブ情報で判定する。
  // 最後に見た時刻は、一般設定の時間以上表示したときの時刻にする（#94）
  const openTabs = await withViewTimes(
    browser,
    await browser.tabs.query({ currentWindow: true }),
    settings?.viewMinutes ?? DEFAULT_VIEW_MINUTES,
  );
  const tabs = openTabs.flatMap((tab) =>
    tab.id === undefined || !tab.url || tab.url === window.location.href
      ? []
      : [{ ...tab, id: tab.id, url: tab.url }],
  );
  return { snapshot: { tabs, groups: findDuplicateTabs(tabs) }, settings };
}

type Snapshot = Awaited<ReturnType<typeof loadTabs>>["snapshot"];
type Filter = "all" | "duplicates" | "unused";

function getDomain(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.hostname || parsed.protocol;
  } catch {
    return "その他";
  }
}

function App() {
  const [snapshot, setSnapshot] = useState<Snapshot>({ tabs: [], groups: [] });
  const [selected, setSelected] = useState<Map<number, string>>(new Map());
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [standalone, setStandalone] = useState(false);
  // 一般設定の「見ていないタブ」とみなす日数
  const [unusedDays, setUnusedDays] = useState(DEFAULT_UNUSED_TAB_DAYS);
  // 一般設定の「いつも守るサイト」。このサイトのタブは閉じる候補にしない
  const [protectedSites, setProtectedSites] = useState<string[]>([]);

  /** 読み直した一般設定を画面に反映する。読めなかったとき（null）は、表示中の値のままにする */
  const applySettings = useCallback((settings: ExtensionSettings | null) => {
    if (!settings) return;
    setUnusedDays(settings.unusedTabDays);
    setProtectedSites((current) => reloadedProtectedSites(settings, current));
  }, []);

  // 開いたとき・「更新」を押したとき。タブと一緒に一般設定（守るサイト・日数）も読み直す（#100）
  const refresh = useCallback(async () => {
    setBusy(true);
    setSelected(new Map());
    try {
      const { snapshot, settings } = await loadTabs();
      setSnapshot(snapshot);
      applySettings(settings);
      setMessage("");
    } catch {
      setMessage("タブ一覧を取得できませんでした。");
    } finally {
      setBusy(false);
    }
  }, [applySettings]);

  useEffect(() => {
    void refresh();
    void browser.tabs
      .getCurrent()
      .then((tab) => setStandalone(tab !== undefined))
      .catch(() => {});
  }, [refresh]);

  const duplicates = new Map(
    snapshot.groups.flatMap(({ tabs }) => tabs.map((tab) => [tab.id, tab])),
  );
  // いつも守るサイトのタブは、重複・未使用の候補に入れない（ポップアップ・Webと同じ）
  const protectedIds = protectedTabIds(snapshot.tabs, protectedSites);
  const candidates = closableDuplicates(snapshot.groups, protectedSites);
  const closable = new Set(candidates.map((tab) => tab.id));
  // ポップアップの「未使用を削除」と同じ基準（表示中・ピン留め・音が出ているタブは含めない）
  const unused = new Set(
    findUnusedTabs(snapshot.tabs, Date.now(), unusedDays)
      .map((tab) => tab.id)
      .filter((id) => !protectedIds.has(id)),
  );
  const search = query.trim().toLowerCase();
  const domains = new Map<string, Snapshot["tabs"]>();

  for (const tab of snapshot.tabs) {
    if (filter === "duplicates" && !duplicates.has(tab.id)) continue;
    if (filter === "unused" && !unused.has(tab.id)) continue;
    if (!tab.title?.toLowerCase().includes(search) && !tab.url.toLowerCase().includes(search))
      continue;

    const domain = getDomain(tab.url);
    const tabs = domains.get(domain) ?? [];
    tabs.push(tab);
    domains.set(domain, tabs);
  }

  function toggleTabs(tabs: readonly { id: number; url: string }[], checked: boolean) {
    setSelected((previous) => {
      const next = new Map(previous);
      for (const { id, url } of tabs) {
        if (checked) next.set(id, url);
        else next.delete(id);
      }
      return next;
    });
  }

  async function closeTabs(selection: ReadonlyMap<number, string>) {
    if (busy || selection.size === 0) return;
    setBusy(true);
    setSelected(new Map());
    try {
      // 選択後に URL が変わったタブや、閉じる候補から外れたタブを再確認する。
      // いつも守るサイトも読み直す（確かめている間に、Webで守るサイトが増えた場合も閉じない）
      // 読めなければ、画面に出している守るサイトで確かめる
      const { snapshot: latest, settings } = await loadTabs();
      const latestSites = reloadedProtectedSites(settings, protectedSites);
      setProtectedSites(latestSites);
      const ids = closableDuplicates(latest.groups, latestSites)
        .filter((tab) => selection.get(tab.id) === tab.url)
        .map((tab) => tab.id);

      if (ids.length !== selection.size) {
        setSnapshot(latest);
        setMessage("タブの状態が変わりました。閉じるタブを選び直してください。");
        return;
      }

      await browser.tabs.remove(ids);
      setSnapshot((await loadTabs()).snapshot);
      setMessage(`${ids.length}件のタブを閉じました。`);
    } catch {
      setMessage("操作を完了できませんでした。一覧を更新して確認してください。");
    } finally {
      setBusy(false);
    }
  }

  const stats = [
    {
      id: "all",
      label: "開いているタブ",
      count: snapshot.tabs.length,
      icon: AppWindow,
      tone: "mint",
    },
    { id: "duplicates", label: "重複候補", count: candidates.length, icon: Copy, tone: "red" },
    { id: "unused", label: "長期間未使用", count: unused.size, icon: Clock, tone: "amber" },
  ] as const;

  return (
    <>
      <header className="header">
        <img className="brand-mark" src="/icon/48.png" alt="" width={32} height={32} />
        <strong>Protab</strong>
        {!standalone && (
          <a href={window.location.href} target="_blank" rel="noreferrer">
            タブで開く <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        )}
      </header>
      <main>
        <h1>タブの整理</h1>
        <p className="description">現在のウィンドウのタブを確認し、重複を整理できます。</p>

        <div className="stats">
          {stats.map(({ id, label, count, icon: Icon, tone }) => (
            <button
              key={id}
              type="button"
              className={`stat ${tone}`}
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
            >
              <span className="tile">
                <Icon size={16} aria-hidden="true" />
              </span>
              <span>
                <strong>{count}件</strong> {label}
              </span>
            </button>
          ))}
        </div>

        <div className="toolbar">
          <label className="search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label="タイトル・URLで検索"
              placeholder="タイトル・URLで検索"
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
            />
          </label>
          <button type="button" className="plain" disabled={busy} onClick={() => void refresh()}>
            <RefreshCw size={14} aria-hidden="true" /> 更新
          </button>
        </div>

        <div className="selection">
          <span>選択中 {selected.size}件</span>
          <button
            type="button"
            className="plain"
            disabled={busy || !selected.size}
            onClick={() => void closeTabs(selected)}
          >
            選択したタブを閉じる <ArrowUpRight size={14} aria-hidden="true" />
          </button>
        </div>
        {(message || busy) && <p role="status">{busy ? "処理中…" : message}</p>}

        <section className="list" aria-labelledby="tabs-heading">
          <h2 id="tabs-heading">開いているタブ</h2>
          {!busy && domains.size === 0 && <p className="description">該当するタブはありません。</p>}
          {[...domains].map(([domain, tabs]) => {
            const selectable = tabs.filter((tab) => closable.has(tab.id));
            const allSelected =
              selectable.length > 0 && selectable.every((tab) => selected.has(tab.id));

            return (
              <details key={domain} open>
                <summary>
                  {domain} <span>{tabs.length}件</span>
                </summary>
                {selectable.length > 0 && (
                  <button
                    type="button"
                    className="plain group-action"
                    disabled={busy}
                    onClick={() => toggleTabs(selectable, !allSelected)}
                  >
                    {allSelected ? "候補の選択を解除" : "重複候補をすべて選択"}
                  </button>
                )}
                {tabs.map((tab) => {
                  const duplicate = duplicates.get(tab.id);
                  return (
                    <label className="tab-row" key={tab.id}>
                      <input
                        type="checkbox"
                        checked={selected.has(tab.id)}
                        disabled={busy || !closable.has(tab.id)}
                        onChange={(event) => toggleTabs([tab], event.currentTarget.checked)}
                      />
                      <SiteIcon
                        url={tab.url}
                        favIconUrl={tab.favIconUrl}
                        imageClassName="tile favicon-tile"
                        initialClassName="tile mint initial-tile"
                        size={32}
                      />
                      <span className="tab-text">
                        <strong>{tab.title || tab.url}</strong>
                        <small>{tab.url}</small>
                      </span>
                      {protectedIds.has(tab.id) ? (
                        <span className="badge mint">守る</span>
                      ) : (
                        duplicate && (
                          <span className={`badge ${duplicate.keep ? "mint" : "red"}`}>
                            {duplicate.keep ? "残す" : "重複"}
                          </span>
                        )
                      )}
                      {unused.has(tab.id) && (
                        <span className="badge amber">{unusedDays}日以上未使用</span>
                      )}
                    </label>
                  );
                })}
              </details>
            );
          })}
        </section>

        <section aria-labelledby="preview-heading">
          <h2 id="preview-heading">整理のプレビュー</h2>
          <div className="preview">
            <div className="preview-title">
              <span className="tile red">
                <Copy size={16} aria-hidden="true" />
              </span>
              <strong>重複タブを削除</strong>
              <span className="badge red">{candidates.length}件</span>
            </div>
            {candidates.length > 0 ? (
              <ul>
                {candidates.slice(0, 3).map((tab) => (
                  <li key={tab.id}>{tab.title}</li>
                ))}
              </ul>
            ) : (
              <p className="description">閉じられる重複タブはありません。</p>
            )}
            <button
              className="close-all"
              type="button"
              disabled={busy || candidates.length === 0}
              onClick={() => void closeTabs(new Map(candidates.map((tab) => [tab.id, tab.url])))}
            >
              重複候補 {candidates.length}件を閉じる
            </button>
          </div>
        </section>
      </main>
    </>
  );
}

const root = document.getElementById("root");
if (!root) {
  throw new Error("Protab dashboard is missing its root element.");
}
createRoot(root).render(<App />);
