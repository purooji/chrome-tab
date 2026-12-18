import type { browser as wxtBrowser } from "wxt/browser";
import { loadSettings } from "./settings-store";
import {
  forgetTab,
  loadViewTimes,
  rememberTabs,
  replaceTab,
  saveViewTimes,
  switchVisibleTab,
  type ViewTimes,
  viewMinutesToMs,
} from "./view-time";

// いちばん前のウィンドウで表示しているタブを測る（#94、view-time.ts）。
// Service Workerの起動ごとに同期的に呼ぶこと（MV3ではリスナーをトップレベルで登録する必要がある）。

type BrowserApi = typeof wxtBrowser;

/** chrome.windows.WINDOW_ID_NONE（Chromeが前に無い） */
const WINDOW_ID_NONE = -1;

export function registerViewTracker(browser: BrowserApi): void {
  // 同時に届いたイベントで storage.session の読み書きがぶつからないよう、処理を順番に行う
  let queue: Promise<void> = Promise.resolve();
  const update = (
    change: (state: ViewTimes, now: number, viewMs: number) => ViewTimes | Promise<ViewTimes>,
  ) => {
    queue = queue
      .then(async () => {
        const [state, { viewMinutes }] = await Promise.all([
          loadViewTimes(browser.storage.session),
          loadSettings(),
        ]);
        const next = await change(state, Date.now(), viewMinutesToMs(viewMinutes));
        if (next !== state) await saveViewTimes(browser.storage.session, next);
      })
      .catch((error: unknown) => {
        console.error("タブを表示した時間を記録できませんでした。", error);
      });
  };

  /** いちばん前のウィンドウで表示しているタブ。Chromeが前に無ければ null */
  const visibleTabId = async (): Promise<number | null> => {
    const window = await browser.windows.getLastFocused();
    if (!window.focused || window.id === undefined) return null;
    const [tab] = await browser.tabs.query({ active: true, windowId: window.id });
    return tab?.id ?? null;
  };

  // 起動したとき：今あるタブのはじめの時刻を入れ、いま出ているタブから測る
  // （止まっていた service worker が起きたときも、同じタブなら続きから測る）
  update(async (state, now, viewMs) =>
    switchVisibleTab(
      rememberTabs(state, await browser.tabs.query({}), now),
      await visibleTabId(),
      now,
      viewMs,
    ),
  );

  browser.tabs.onCreated.addListener((tab) => {
    update((state, now) => rememberTabs(state, [{ id: tab.id }], now));
  });

  browser.tabs.onActivated.addListener(({ tabId, windowId }) => {
    update(async (state, now, viewMs) => {
      const window = await browser.windows.get(windowId);
      // 後ろのウィンドウで切り替わっただけなら、画面には出ていない
      return window.focused ? switchVisibleTab(state, tabId, now, viewMs) : state;
    });
  });

  browser.windows.onFocusChanged.addListener((windowId) => {
    update(async (state, now, viewMs) =>
      switchVisibleTab(
        state,
        windowId === WINDOW_ID_NONE ? null : await visibleTabId(),
        now,
        viewMs,
      ),
    );
  });

  browser.tabs.onRemoved.addListener((tabId) => {
    update((state) => forgetTab(state, tabId));
  });

  browser.tabs.onReplaced.addListener((addedTabId, removedTabId) => {
    update((state) => replaceTab(state, addedTabId, removedTabId));
  });
}
