import { isAllowedTabUrl, normalizeUrl, toGroupKey } from "@tab-tidy/shared";
import type { TabEvent, UsageLogDb } from "./db";
import { resolveSession, type SessionState } from "./session";

export const RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

export type TabSnapshot = {
  id?: number;
  windowId?: number;
  url?: string;
  title?: string;
  active?: boolean;
};

export type RecorderDeps = {
  db: UsageLogDb;
  loadSessions: () => Promise<SessionState>;
  saveSessions: (state: SessionState) => Promise<void>;
  now: () => number;
  createId: () => string;
};

type PageInfo = { url: string; domain: string; groupKey: string };

function toPageInfo(rawUrl: string | undefined): PageInfo | null {
  if (!rawUrl || !isAllowedTabUrl(rawUrl)) {
    return null;
  }
  const url = normalizeUrl(rawUrl);
  const groupKey = toGroupKey(url);
  if (groupKey === null) {
    return null;
  }
  return { url, domain: new URL(url).hostname, groupKey };
}

async function findOpenEvent(db: UsageLogDb, tabId: number): Promise<TabEvent | undefined> {
  const events = await db.tabEvents
    .where("tabId")
    .equals(tabId)
    .filter((event) => event.closedAt === null)
    .sortBy("openedAt");
  return events.at(-1);
}

export function createRecorder(deps: RecorderDeps) {
  const { db } = deps;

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
    });
  }

  /**
   * タブのURLが確定・変化したとき（onCreated / onUpdated）に呼ぶ。
   * - 同じURL：何もしない
   * - 同じgroupKey内の移動：同じレコードのURLを更新（SPAの細かな遷移でレコードを増やさない）
   * - 別のgroupKeyへ移動：前のレコードを閉じて新しく開く
   * - http/https以外へ移動：前のレコードを閉じる
   */
  async function recordUrl(tab: TabSnapshot): Promise<void> {
    if (tab.id === undefined || tab.windowId === undefined) {
      return;
    }
    const at = deps.now();
    const page = toPageInfo(tab.url);
    const open = await findOpenEvent(db, tab.id);

    if (open && page && open.groupKey === page.groupKey) {
      if (open.url !== page.url) {
        await db.tabEvents.update(open.id, { url: page.url, title: tab.title ?? open.title });
      }
      return;
    }
    if (open) {
      await db.tabEvents.update(open.id, { closedAt: at });
    }
    if (page) {
      const sessionId = await nextSessionId(tab.windowId, at);
      await addEvent({ ...tab, id: tab.id, windowId: tab.windowId }, page, "opened", sessionId, at);
    }
  }

  async function recordTitle(tabId: number, title: string): Promise<void> {
    const open = await findOpenEvent(db, tabId);
    if (open && open.title !== title) {
      await db.tabEvents.update(open.id, { title });
    }
  }

  async function recordActivated(tabId: number): Promise<void> {
    const open = await findOpenEvent(db, tabId);
    if (open) {
      await db.tabEvents.update(open.id, { lastActivatedAt: deps.now() });
    }
  }

  async function recordClosed(tabId: number): Promise<void> {
    const open = await findOpenEvent(db, tabId);
    if (open) {
      await db.tabEvents.update(open.id, { closedAt: deps.now() });
    }
  }

  /** プリレンダー等でタブIDが差し替わったとき（tabs.onReplaced） */
  async function recordReplaced(addedTabId: number, removedTabId: number): Promise<void> {
    const open = await findOpenEvent(db, removedTabId);
    if (open) {
      await db.tabEvents.update(open.id, { tabId: addedTabId });
    }
  }

  /**
   * 記録と実際のタブを突き合わせる。
   * - ブラウザ起動時（closeAllOpen=true）：前回のタブIDは無効なので、開いたままの記録をすべて閉じる
   * - インストール・更新時：今は存在しないタブの記録だけ閉じる
   * 閉じた正確な時刻は分からないため、最後に確認できた時刻（lastActivatedAt ?? openedAt）を使う。
   * その後、まだ記録のない開いているタブを snapshot として取り込む。
   */
  async function syncOpenTabs(tabs: readonly TabSnapshot[], closeAllOpen: boolean): Promise<void> {
    const at = deps.now();
    const liveTabIds = new Set(tabs.map((tab) => tab.id));
    const openEvents = await db.tabEvents.filter((event) => event.closedAt === null).toArray();
    const trackedTabIds = new Set<number>();

    for (const event of openEvents) {
      if (closeAllOpen || !liveTabIds.has(event.tabId)) {
        await db.tabEvents.update(event.id, {
          closedAt: event.lastActivatedAt ?? event.openedAt,
        });
      } else {
        trackedTabIds.add(event.tabId);
      }
    }

    const sessionIds = new Map<number, string>();
    for (const tab of tabs) {
      if (tab.id === undefined || tab.windowId === undefined || trackedTabIds.has(tab.id)) {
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
