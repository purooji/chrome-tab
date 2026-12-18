import type { Browser, browser as wxtBrowser } from "wxt/browser";

// 「○分以上表示したら『見た』とみなす」（#94）。
// Chromeの tab.lastAccessed はタブに切り替えた瞬間に変わるので、一瞬通り過ぎただけでも「見た」になる。
// そこで、いちばん前のウィンドウで表示しているタブを background で測り、一般設定の時間以上
// 表示したときだけ「最後に見た時刻」を記録する。「見ていないタブ」の判定は、この時刻に置き換えて行う。
//
// 記録は chrome.storage.session に置く（service worker が止まっても消えない。Chromeを終了すると消える。
// 再起動でタブのIDが変わるので、残しても使えない）。

export const VIEW_TIMES_STORAGE_KEY = "viewTimes";

export type ViewTimes = {
  /**
   * タブID → 「最後に見た時刻」（epoch ms）。測り始めたときに開いていたタブは、そのときの
   * tab.lastAccessed、あとから開いたタブは開いた時刻から始め、決めた時間以上表示したら更新する
   */
  seen: Record<string, number>;
  /** いま画面に出ているタブと、出し始めた時刻。Chromeが前に無いときは null */
  current: { tabId: number; since: number } | null;
};

export const EMPTY_VIEW_TIMES: ViewTimes = { seen: {}, current: null };

const MINUTE_MS = 60_000;

/** 一般設定の分を、ミリ秒にする */
export function viewMinutesToMs(minutes: number): number {
  return Math.max(0, minutes) * MINUTE_MS;
}

/** 保存された値を読む。壊れていれば空にする */
export function parseViewTimes(value: unknown): ViewTimes {
  if (typeof value !== "object" || value === null) return EMPTY_VIEW_TIMES;
  const { seen, current } = value as Partial<Record<keyof ViewTimes, unknown>>;
  const validSeen =
    typeof seen === "object" && seen !== null
      ? Object.fromEntries(
          Object.entries(seen).filter(
            ([, time]) => typeof time === "number" && Number.isFinite(time),
          ),
        )
      : {};
  const validCurrent =
    typeof current === "object" &&
    current !== null &&
    typeof (current as { tabId?: unknown }).tabId === "number" &&
    typeof (current as { since?: unknown }).since === "number"
      ? (current as { tabId: number; since: number })
      : null;
  return { seen: validSeen, current: validCurrent };
}

/**
 * 画面に出ているタブが変わった（tabId が null なら、Chromeが前に無くなった）。
 * それまで出ていたタブが viewMs 以上出ていたら「見た」にする。同じタブのままなら、出し始めた時刻は変えない
 */
export function switchVisibleTab(
  state: ViewTimes,
  tabId: number | null,
  now: number,
  viewMs: number,
): ViewTimes {
  const { current } = state;
  const seen =
    current && now - current.since >= viewMs ? { ...state.seen, [current.tabId]: now } : state.seen;
  if (current && current.tabId === tabId) {
    return { seen, current };
  }
  return { seen, current: tabId === null ? null : { tabId, since: now } };
}

/** まだ記録の無いタブに、はじめの時刻を入れる（記録のあるタブは変えない） */
export function rememberTabs(
  state: ViewTimes,
  tabs: readonly { id?: number; lastAccessed?: number }[],
  now: number,
): ViewTimes {
  const added = tabs.filter((tab) => tab.id !== undefined && !(String(tab.id) in state.seen));
  if (added.length === 0) return state;
  const seen = { ...state.seen };
  for (const tab of added) {
    seen[String(tab.id)] = tab.lastAccessed ?? now;
  }
  return { ...state, seen };
}

/** 閉じたタブの記録を消す */
export function forgetTab(state: ViewTimes, tabId: number): ViewTimes {
  const { [String(tabId)]: _removed, ...seen } = state.seen;
  return { seen, current: state.current?.tabId === tabId ? null : state.current };
}

/** タブのIDが入れ替わった（プリレンダリングなど）。記録を新しいIDに移す */
export function replaceTab(state: ViewTimes, addedTabId: number, removedTabId: number): ViewTimes {
  const time = state.seen[String(removedTabId)];
  const forgotten = forgetTab(state, removedTabId);
  return {
    seen: time === undefined ? forgotten.seen : { ...forgotten.seen, [addedTabId]: time },
    current:
      state.current?.tabId === removedTabId
        ? { tabId: addedTabId, since: state.current.since }
        : forgotten.current,
  };
}

/**
 * 「見ていないタブ」の判定に使う、タブの最後に見た時刻。
 * viewMs が 0（すぐ）なら、今までどおり Chromeの lastAccessed。記録が無いタブも lastAccessed
 */
export function lastViewedAt(
  tab: { id?: number; lastAccessed?: number },
  state: ViewTimes,
  now: number,
  viewMs: number,
): number | undefined {
  if (viewMs <= 0 || tab.id === undefined) return tab.lastAccessed;
  const { current } = state;
  if (current?.tabId === tab.id && now - current.since >= viewMs) return now;
  return state.seen[String(tab.id)] ?? tab.lastAccessed;
}

/** タブの lastAccessed を、「最後に見た時刻」に置き換える */
export function applyViewTimes<T extends { id?: number; lastAccessed?: number }>(
  tabs: readonly T[],
  state: ViewTimes,
  now: number,
  viewMs: number,
): T[] {
  return tabs.map((tab) => ({ ...tab, lastAccessed: lastViewedAt(tab, state, now, viewMs) }));
}

// ---- 保存・読み込み ----

type SessionStorage = Pick<typeof wxtBrowser.storage.session, "get" | "set">;

export async function loadViewTimes(storage: SessionStorage): Promise<ViewTimes> {
  const stored = await storage.get(VIEW_TIMES_STORAGE_KEY);
  return parseViewTimes(stored[VIEW_TIMES_STORAGE_KEY]);
}

export async function saveViewTimes(storage: SessionStorage, state: ViewTimes): Promise<void> {
  await storage.set({ [VIEW_TIMES_STORAGE_KEY]: state });
}

type ViewTimeBrowser = {
  storage: { session: SessionStorage };
};

/**
 * タブの一覧の lastAccessed を、保存してある「最後に見た時刻」に置き換える
 * （ポップアップ・サイドパネル・Webのタブの整理で使う）。読めなければ、そのまま返す
 */
export async function withViewTimes<T extends { id?: number; lastAccessed?: number }>(
  api: ViewTimeBrowser,
  tabs: readonly T[],
  viewMinutes: number,
): Promise<T[]> {
  try {
    const state = await loadViewTimes(api.storage.session);
    return applyViewTimes(tabs, state, Date.now(), viewMinutesToMs(viewMinutes));
  } catch (error) {
    console.error("表示した時間を読めませんでした。", error);
    return [...tabs];
  }
}

/** タブを探す・閉じるAPIを、「最後に見た時刻」に置き換えたタブを返すものに包む（ポップアップの確認画面） */
export function viewAwareTabsApi(
  api: ViewTimeBrowser & { tabs: Pick<typeof wxtBrowser.tabs, "query" | "remove"> },
  loadViewMinutes: () => Promise<number>,
): { tabs: Pick<typeof wxtBrowser.tabs, "query" | "remove"> } {
  const query = async (info: Browser.tabs.QueryInfo) =>
    withViewTimes(api, await api.tabs.query(info), await loadViewMinutes());
  return {
    tabs: {
      query: query as typeof wxtBrowser.tabs.query,
      remove: ((ids: number[]) => api.tabs.remove(ids)) as typeof wxtBrowser.tabs.remove,
    },
  };
}
