import type { browser as wxtBrowser } from "wxt/browser";
import { createUsageLogDb } from "./db";
import { createRecorder, type UsageLogRecorder } from "./recorder";
import type { SessionState } from "./session";

export const CLEANUP_ALARM_NAME = "usage-log-cleanup";
const CLEANUP_PERIOD_MINUTES = 24 * 60;
const SESSIONS_STORAGE_KEY = "usageLogSessions";

type BrowserApi = typeof wxtBrowser;

/**
 * タブのイベントを利用ログに記録するリスナーを登録する。
 * Service Workerの起動ごとに同期的に呼ぶこと（MV3ではリスナーをトップレベルで登録する必要がある）。
 */
export function registerUsageLog(
  browser: BrowserApi,
  recorder: UsageLogRecorder = createDefaultRecorder(browser),
): void {
  // タブを一括で開くとイベントが同時に届き、storage.session の読み書きが競合して
  // 同じまとまりのタブに別々の sessionId が振られてしまうため、処理を直列化する。
  let queue: Promise<void> = Promise.resolve();
  const enqueue = (task: () => Promise<unknown>) => {
    queue = queue.then(task).then(
      () => undefined,
      (error: unknown) => {
        console.error("利用ログを記録できませんでした。", error);
      },
    );
  };

  browser.tabs.onCreated.addListener((tab) => {
    if (tab.url) {
      enqueue(() => recorder.recordUrl(tab));
    }
  });

  browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.url !== undefined) {
      enqueue(() => recorder.recordUrl(tab));
    }
    const { title } = changeInfo;
    if (title !== undefined) {
      enqueue(() => recorder.recordTitle(tabId, title));
    }
  });

  browser.tabs.onActivated.addListener(({ tabId }) => {
    enqueue(() => recorder.recordActivated(tabId));
  });

  // ウィンドウを切り替えただけでは tabs.onActivated が発火しないため、切り替え先のアクティブタブを記録する
  browser.windows.onFocusChanged.addListener((windowId) => {
    if (windowId === browser.windows.WINDOW_ID_NONE) {
      return;
    }
    enqueue(async () => {
      const [tab] = await browser.tabs.query({ active: true, windowId });
      if (tab?.id !== undefined) {
        await recorder.recordActivated(tab.id);
      }
    });
  });

  browser.tabs.onRemoved.addListener((tabId) => {
    enqueue(() => recorder.recordClosed(tabId));
  });

  browser.tabs.onReplaced.addListener((addedTabId, removedTabId) => {
    enqueue(() => recorder.recordReplaced(addedTabId, removedTabId));
  });

  browser.runtime.onStartup.addListener(() => {
    enqueue(async () => recorder.syncOpenTabs(await browser.tabs.query({}), true));
    enqueue(() => ensureCleanupAlarm(browser));
  });

  browser.runtime.onInstalled.addListener(() => {
    enqueue(async () => recorder.syncOpenTabs(await browser.tabs.query({}), false));
    enqueue(() => ensureCleanupAlarm(browser));
  });

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === CLEANUP_ALARM_NAME) {
      enqueue(() => recorder.deleteExpired());
    }
  });
}

async function ensureCleanupAlarm(browser: BrowserApi): Promise<void> {
  // 作り直すと次回実行までのタイマーがリセットされるため、無いときだけ作る
  if (await browser.alarms.get(CLEANUP_ALARM_NAME)) {
    return;
  }
  await browser.alarms.create(CLEANUP_ALARM_NAME, {
    delayInMinutes: 1,
    periodInMinutes: CLEANUP_PERIOD_MINUTES,
  });
}

function createDefaultRecorder(browser: BrowserApi): UsageLogRecorder {
  return createRecorder({
    db: createUsageLogDb(),
    loadSessions: async () => {
      const stored = await browser.storage.session.get(SESSIONS_STORAGE_KEY);
      return (stored[SESSIONS_STORAGE_KEY] as SessionState | undefined) ?? {};
    },
    saveSessions: (state) => browser.storage.session.set({ [SESSIONS_STORAGE_KEY]: state }),
    now: () => Date.now(),
    createId: () => crypto.randomUUID(),
  });
}
