import { Search, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { browser } from "wxt/browser";
import {
  type SearchableGroup,
  type SearchableTab,
  searchTabs,
  type TabSearchResult,
} from "../../utils/tab-search";

type Props = {
  /** 検索している間は、整理のボタンやプリセットを隠す */
  onSearchingChange: (searching: boolean) => void;
};

type OpenTabs = {
  tabs: SearchableTab[];
  groups: SearchableGroup[];
  currentWindowId?: number;
};

/**
 * タブグループの名前を読む。ストア向けの版には tabGroups の権限が無く browser.tabGroups が無いので、
 * そのときはグループの名前では探さない（タブの検索はそのまま使える）
 */
async function loadGroups(): Promise<SearchableGroup[]> {
  try {
    return (await browser.tabGroups?.query({})) ?? [];
  } catch {
    return [];
  }
}

/** すべてのウィンドウのタブと、タブグループの名前を読む */
async function loadOpenTabs(): Promise<OpenTabs> {
  const [tabs, groups, current] = await Promise.all([
    browser.tabs.query({}),
    loadGroups(),
    browser.windows.getCurrent().catch(() => undefined),
  ]);
  return { tabs, groups, currentWindowId: current?.id };
}

/** 一覧に出すURL。https:// と末尾の / は省く */
function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

/** ファビコンが無い・読めないときに出す、サイトの頭文字 */
function siteInitial(url: string): string {
  try {
    return (
      new URL(url).hostname
        .replace(/^www\./, "")
        .charAt(0)
        .toUpperCase() || "?"
    );
  } catch {
    return "?";
  }
}

/** ポップアップから読めるファビコンだけを使う（chrome:// などは読めない） */
function usableFavicon(url?: string): string | undefined {
  return url && /^(https?:|data:image\/)/.test(url) ? url : undefined;
}

function SiteIcon({ result }: { result: TabSearchResult }) {
  const [failed, setFailed] = useState(false);
  const favicon = usableFavicon(result.favIconUrl);
  if (favicon && !failed) {
    return (
      <img
        className="search-favicon"
        src={favicon}
        alt=""
        width={18}
        height={18}
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <span className="search-initial" aria-hidden="true">
      {siteInitial(result.url)}
    </span>
  );
}

/**
 * 開いているタブの検索（#8）。タイトル・URL・サービス名・タブグループの名前で探し、押すとそのタブへ切り替える。
 * ↑↓で選び、Enterで開き、Escで検索をやめる
 */
export default function TabSearch({ onSearchingChange }: Props) {
  const [query, setQuery] = useState("");
  const [openTabs, setOpenTabs] = useState<OpenTabs | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const searching = query.trim() !== "";
  const results = useMemo(
    () => (openTabs ? searchTabs(openTabs.tabs, openTabs.groups, query) : []),
    [openTabs, query],
  );

  useEffect(() => {
    onSearchingChange(searching);
  }, [searching, onSearchingChange]);

  // ポップアップを開いたらすぐ打てるよう、検索欄にフォーカスし、タブを読んでおく
  useEffect(() => {
    inputRef.current?.focus();
    loadOpenTabs().then(setOpenTabs, (error: unknown) => {
      console.error("タブを読み込めませんでした。", error);
      setFailed(true);
    });
  }, []);

  // 言葉が変わったら、いちばん上を選び直す
  // biome-ignore lint/correctness/useExhaustiveDependencies: 言葉が変わったときだけ選び直す
  useEffect(() => {
    setSelected(0);
  }, [query]);

  // 選んでいる行が見えるようにスクロールする
  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${selected}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  async function openTab(result: TabSearchResult) {
    try {
      await browser.tabs.update(result.id, { active: true });
      await browser.windows.update(result.windowId, { focused: true });
      window.close();
    } catch (error) {
      // 検索している間に閉じられたタブなど。読み直して、一覧から消す
      console.error("タブを開けませんでした。", error);
      loadOpenTabs().then(setOpenTabs, () => undefined);
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    // 日本語の変換中のキー（変換を確定する Enter・変換をやめる Esc・候補を選ぶ ↑↓）は、
    // 検索の操作にしない。Chromeは変換中のキーを key: "Process" で送ることもある
    if (event.nativeEvent.isComposing || event.key === "Process") return;
    if (!searching) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelected((index) => Math.min(index + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelected((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const result = results[selected];
      if (result) void openTab(result);
    } else if (event.key === "Escape") {
      // 検索をやめるだけにする（ポップアップは閉じない）
      event.preventDefault();
      setQuery("");
    }
  }

  const activeId = searching && results[selected] ? `${listId}-${selected}` : undefined;

  return (
    <>
      <div className="search-box">
        <Search size={17} aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="開いているタブを検索"
          aria-expanded={searching}
          aria-controls={listId}
          aria-activedescendant={activeId}
          aria-autocomplete="list"
          placeholder="タイトル・URL・サービス名で検索"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          onKeyDown={handleKeyDown}
        />
        {searching ? (
          <button
            type="button"
            className="search-clear"
            aria-label="検索をやめる"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {searching ? (
        <section className="search-results" aria-label="検索結果">
          <p className="search-count" aria-live="polite">
            {failed
              ? "タブを読み込めませんでした"
              : openTabs === null
                ? "タブを読み込んでいます…"
                : results.length
                  ? `${results.length}件のタブ`
                  : "見つかりませんでした"}
          </p>
          {results.length ? (
            <div id={listId} ref={listRef} className="search-list" role="listbox">
              {results.map((result, index) => (
                // キーボードでは検索欄（combobox）から↑↓・Enterで選んで開くので、行にはキー操作を付けない
                // biome-ignore lint/a11y/useKeyWithClickEvents: 上のとおり、キー操作は検索欄で受ける
                <div
                  key={result.id}
                  id={`${listId}-${index}`}
                  data-index={index}
                  role="option"
                  tabIndex={-1}
                  aria-selected={index === selected}
                  className={index === selected ? "search-row is-selected" : "search-row"}
                  onMouseEnter={() => setSelected(index)}
                  onClick={() => void openTab(result)}
                >
                  <SiteIcon result={result} />
                  <span className="search-text">
                    <strong>{result.title}</strong>
                    <span className="search-url">{shortUrl(result.url)}</span>
                  </span>
                  <span className="search-meta">
                    {result.groupTitle ? (
                      <span className="search-group">{result.groupTitle}</span>
                    ) : null}
                    {openTabs?.currentWindowId !== undefined &&
                    result.windowId !== openTabs.currentWindowId ? (
                      <span className="search-window">別のウィンドウ</span>
                    ) : null}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
          {results.length ? (
            <p className="search-hint">↑↓ で選ぶ・Enter で開く・Esc で戻る</p>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
