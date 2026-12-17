import { isAllowedTabUrl, toGroupKey } from "@tab-tidy/shared";
import type { TabEvent, UsageLogDb } from "./db";
import { resolveSession, type SessionState } from "./session";
import { toLogUrl } from "./url";

export const RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * ブラウザ起動直後にこの時間内に開かれたタブは、前回のタブの復元とみなして snapshot として記録する。
 * 復元されたタブの tabs.onCreated は runtime.onStartup より先に届くことがあり、
 * opened として記録すると「一緒に開いたタブ」の偽データになるため。
 */
export const STARTUP_RESTORE_MS = 15 * 1000;

export type SyncReason = "startup" | "installed";

export type TabSnapshot = {
  id?: number;
  windowId?: number;
  url?: string;
  title?: string;
  active?: boolean;
  incognito?: boolean;
};

export type RecorderDeps = {
  db: UsageLogDb;
  loadSessions: () => Promise<SessionState>;
  saveSessions: (state: SessionState) => Promise<void>;
  now: () => number;
  createId: () => string;
  /** 今回のブラウザセッションが始まった時刻（storage.session に保存。再起動でリセットされる） */
  getBrowserStartedAt: () => Promise<number>;
};

type PageInfo = { url: string; domain: string; groupKey: string };

function toPageInfo(rawUrl: string | undefined): PageInfo | null {
  if (!rawUrl || !isAllowedTabUrl(rawUrl)) {
    return null;
  }
  const url = toLogUrl(rawUrl);
  const groupKey = toGroupKey(url);
  if (groupKey === null) {
    return null;
  }
  return { url, domain: new URL(url).hostname, groupKey };
}

export function createRecorder(deps: RecorderDeps) {
  const { db } = deps;

  /**
   * そのタブの開いている記録。前回のブラウザセッションの記録は、再起動後に同じタブIDが
   * 振り直されることがあるため対象外にする（onStartup の突き合わせで閉じる）。
   */
  async function findOpenEvent(
    tabId: number,
    browserStartedAt?: number,
  ): Promise<TabEvent | undefined> {
    const startedAt = browserStartedAt ?? (await deps.getBrowserStartedAt());
    const events = await db.tabEvents
      .where("tabId")
      .equals(tabId)
      .filter((event) => event.closedAt === null && event.openedAt >= startedAt)
      .sortBy("openedAt");
    return events.at(-1);
  }

  async function nextSessionId(windowId: number, at: number): Promise<string> {
    const { sessionId, state } = resolveSession(
      await deps.loadSessions(),
      windowId,
      at,
      deps.createId,
    );
    await deps.saveSessions(state);
    return sessionId;
  }

  async function addEvent(
    tab: Required<Pick<TabSnapshot, "id" | "windowId">> & TabSnapshot,
    page: PageInfo,
    source: TabEvent["source"],
    openedBy: TabEvent["openedBy"],
    sessionId: string,
    at: number,
  ) {
    await db.tabEvents.add({
      tabId: tab.id,
      windowId: tab.windowId,
      ...page,
      title: tab.title ?? "",
      openedAt: at,
      closedAt: null,
      lastActivatedAt: tab.active ? at : null,
      sessionId,
      source,
      openedBy,
    });
  }

  /**
   * タブのURLが確定・変化したとき（onCreated / onUpdated）に呼ぶ。
   * - 同じURL（toLogUrl 後。クエリだけの違いは同じページ）：何もしない
   * - 別のURLへ移動：前のレコードを閉じて新しく開く。同じgroupKey内の移動でも分ける
   *   （上書きすると、提案で使う「よく開くURL」の情報が失われるため。まとめるのは集計側で行う）。
   *   同じタブで続けた作業なので、sessionId と source は前のレコードから引き継ぎ、
   *   ウィンドウのセッションは延ばさない。openedBy は navigation にする
   * - http/https以外へ移動：前のレコードを閉じる
   * - シークレットウィンドウのタブ：記録しない
   */
  async function recordUrl(tab: TabSnapshot): Promise<void> {
    if (tab.id === undefined || tab.windowId === undefined || tab.incognito) {
      return;
    }
    const at = deps.now();
    const browserStartedAt = await deps.getBrowserStartedAt();
    const page = toPageInfo(tab.url);
    const open = await findOpenEvent(tab.id, browserStartedAt);

    if (open && page && open.url === page.url) {
      return;
    }
    if (open) {
      await db.tabEvents.update(open.id, { closedAt: at });
    }
    if (!page) {
      return;
    }
    const target = { ...tab, id: tab.id, windowId: tab.windowId };
    if (open) {
      await addEvent(target, page, open.source, "navigation", open.sessionId, at);
    } else if (at - browserStartedAt <= STARTUP_RESTORE_MS) {
      await addEvent(target, page, "snapshot", "tab", deps.createId(), at);
    } else {
      await addEvent(target, page, "opened", "tab", await nextSessionId(tab.windowId, at), at);
    }
  }

  async function recordTitle(tabId: number, title: string): Promise<void> {
    const open = await findOpenEvent(tabId);
    if (open && open.title !== title) {
      await db.tabEvents.update(open.id, { title });
    }
  }

  async function recordActivated(tabId: number): Promise<void> {
    const open = await findOpenEvent(tabId);
    if (open) {
      await db.tabEvents.update(open.id, { lastActivatedAt: deps.now() });
    }
  }

  async function recordClosed(tabId: number): Promise<void> {
    const open = await findOpenEvent(tabId);
    if (open) {
      await db.tabEvents.update(open.id, { closedAt: deps.now() });
    }
  }

  /** プリレンダー等でタブIDが差し替わったとき（tabs.onReplaced） */
  async function recordReplaced(addedTabId: number, removedTabId: number): Promise<void> {
    const open = await findOpenEvent(removedTabId);
    if (open) {
      await db.tabEvents.update(open.id, { tabId: addedTabId });
    }
  }

  /**
   * 記録と実際のタブを突き合わせる。
   * - 今は存在しないタブの記録は閉じる
   * - ブラウザ起動時（startup）：前回のブラウザセッションで開かれた記録はタブIDが無効なので、
   *   同じIDのタブがあってもすべて閉じる。今回のセッションで先に記録された（onStartup より先に
   *   onCreated が届いた）タブは記録を続け、二重に取り込まない
   * 閉じた正確な時刻は分からないため、最後に確認できた時刻（lastActivatedAt ?? openedAt）を使う。
   * その後、まだ記録のない開いているタブを snapshot として取り込む。
   */
  async function syncOpenTabs(tabs: readonly TabSnapshot[], reason: SyncReason): Promise<void> {
    const at = deps.now();
    const browserStartedAt = reason === "startup" ? await deps.getBrowserStartedAt() : null;
    const liveTabIds = new Set(tabs.map((tab) => tab.id));
    const openEvents = await db.tabEvents.filter((event) => event.closedAt === null).toArray();
    const trackedTabIds = new Set<number>();

    for (const event of openEvents) {
      const fromPreviousBrowser = browserStartedAt !== null && event.openedAt < browserStartedAt;
      if (fromPreviousBrowser || !liveTabIds.has(event.tabId)) {
        await db.tabEvents.update(event.id, {
          closedAt: event.lastActivatedAt ?? event.openedAt,
        });
      } else {
        trackedTabIds.add(event.tabId);
      }
    }

    const sessionIds = new Map<number, string>();
    for (const tab of tabs) {
      if (
        tab.id === undefined ||
        tab.windowId === undefined ||
        tab.incognito ||
        trackedTabIds.has(tab.id)
      ) {
        continue;
      }
      const page = toPageInfo(tab.url);
      if (!page) {
        continue;
      }
      let sessionId = sessionIds.get(tab.windowId);
      if (sessionId === undefined) {
        sessionId = deps.createId();
        sessionIds.set(tab.windowId, sessionId);
      }
      await addEvent(
        { ...tab, id: tab.id, windowId: tab.windowId },
        page,
        "snapshot",
        "tab",
        sessionId,
        at,
      );
    }
  }

  /** 保持期間を過ぎた、閉じ済みのレコードを削除する */
  async function deleteExpired(): Promise<number> {
    const cutoff = deps.now() - RETENTION_MS;
    return db.tabEvents
      .where("openedAt")
      .below(cutoff)
      .filter((event) => event.closedAt !== null)
      .delete();
  }

  return {
    recordUrl,
    recordTitle,
    recordActivated,
    recordClosed,
    recordReplaced,
    syncOpenTabs,
    deleteExpired,
  };
}

export type UsageLogRecorder = ReturnType<typeof createRecorder>;
