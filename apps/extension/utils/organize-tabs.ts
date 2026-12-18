import {
  type BrowserTab,
  type ClosedTab,
  isAllowedTabUrl,
  isSamePage,
  usableFaviconUrl,
} from "@tab-tidy/shared";
import type { browser } from "wxt/browser";
import { organizeSimilarTabs } from "./group-similar-tabs";
import { reopenTabs, snapshotTabs } from "./reopen-tabs";

// Webの設定ページの「タブの整理」から頼まれる、タブの操作（#83）。
// 対象は設定ページを開いているウィンドウのタブだけにし、設定ページ自身は一覧にも閉じる対象にも入れない。
// Webから来たタブIDやURLはそのまま信じず、このウィンドウに本当にあるかを確かめてから操作する。

/** テストでモックできるよう、使うAPIだけを受け取る */
export type OrganizeTabsApi = {
  tabs: Pick<typeof browser.tabs, "query" | "remove" | "move" | "create" | "group" | "update">;
  /** タブグループに名前を付ける。tabGroups の権限が無い版では無い */
  tabGroups?: Pick<typeof browser.tabGroups, "update">;
};

/** 頼んできた設定ページのタブ */
export type RequesterTab = { id: number; windowId: number };

/** 設定ページのウィンドウで開いているタブ（設定ページ自身を除く）を、左から順に返す */
export async function listOpenTabs(
  api: OrganizeTabsApi,
  requester: RequesterTab,
): Promise<BrowserTab[]> {
  const tabs = await api.tabs.query({ windowId: requester.windowId });
  return [...tabs]
    .sort((a, b) => a.index - b.index)
    .flatMap((tab) => {
      const url = tab.url || tab.pendingUrl;
      if (tab.id === undefined || tab.id === requester.id || !url) return [];
      const favIconUrl = usableFaviconUrl(tab.favIconUrl);
      return [
        {
          id: tab.id,
          title: tab.title || url,
          url,
          lastAccessed: tab.lastAccessed,
          pinned: tab.pinned,
          ...(favIconUrl ? { favIconUrl } : {}),
        },
      ];
    });
}

/** Webが閉じてほしいタブ（一覧で見たときのURLつき） */
export type CloseTarget = { id: number; url: string };

export type CloseResult = {
  /** 閉じたタブ（「元に戻す」で開き直すための情報） */
  closed: ClosedTab[];
  /** 一覧で見たときからページが変わっていたので、閉じなかったタブの数 */
  skipped: number;
};

/**
 * 選んだタブを閉じ、「元に戻す」で開き直すための情報を返す。
 * このウィンドウに無いタブ・設定ページ自身・ピン留めのタブは閉じない。
 * Webが一覧で見たときからページが変わったタブ（URLが違う）も閉じずに残す（#88）
 */
export async function closeOpenTabs(
  api: OrganizeTabsApi,
  requester: RequesterTab,
  targets: readonly CloseTarget[],
): Promise<CloseResult> {
  const seenUrls = new Map(targets.map((target) => [target.id, target.url]));
  const tabs = await api.tabs.query({ windowId: requester.windowId });
  const candidates = tabs.filter(
    (tab) => tab.id !== undefined && tab.id !== requester.id && !tab.pinned && seenUrls.has(tab.id),
  );
  const closing = candidates.filter((tab) => {
    const url = tab.url || tab.pendingUrl;
    const seenUrl = tab.id === undefined ? undefined : seenUrls.get(tab.id);
    return url !== undefined && seenUrl !== undefined && isSamePage(url, seenUrl);
  });
  const skipped = candidates.length - closing.length;
  if (closing.length === 0) return { closed: [], skipped };
  const closed = snapshotTabs(closing);
  await api.tabs.remove(closing.flatMap((tab) => (tab.id === undefined ? [] : [tab.id])));
  return { closed, skipped };
}

/** 閉じたタブを開き直す。開けるのは、このウィンドウの http / https のページだけ */
export async function reopenClosedTabs(
  api: OrganizeTabsApi,
  requester: RequesterTab,
  closed: readonly ClosedTab[],
): Promise<void> {
  const allowed = closed.filter(
    (tab) => tab.windowId === requester.windowId && isAllowedTabUrl(tab.url),
  );
  await reopenTabs(api, allowed);
}

/**
 * 設定ページのウィンドウの似たタブを並べ替える（ポップアップの「整理する」と同じ）。
 * group が true（一般設定でオン）なら、同じサイトのタブをグループにまとめる。作ったグループの数を返す
 */
export async function sortOpenTabs(
  api: OrganizeTabsApi,
  requester: RequesterTab,
  group = false,
): Promise<number> {
  return organizeSimilarTabs(api, requester.windowId, group);
}

/** タブに切り替える。このウィンドウのタブだけ */
export async function activateOpenTab(
  api: OrganizeTabsApi,
  requester: RequesterTab,
  tabId: number,
): Promise<boolean> {
  const tabs = await api.tabs.query({ windowId: requester.windowId });
  if (!tabs.some((tab) => tab.id === tabId)) return false;
  await api.tabs.update(tabId, { active: true });
  return true;
}
