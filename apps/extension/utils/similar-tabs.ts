import { normalizeUrl, toGroupKey } from "@tab-tidy/shared";
import type { browser } from "wxt/browser";

// 似たタブ（同じ groupKey = ホスト名＋パスの先頭1階層）を隣り合わせに並べ替える（#7）。
//
// - 動かすのは「離れている似たタブ」だけ。塊の最初のタブの直後に、残りのタブを寄せる。
//   それ以外のタブ・タブグループの位置は変えない（似たタブが無ければ何も動かさない）
// - 似たタブの塊はタブグループごとに分けて考える（グループ外のタブはグループ外の塊、
//   グループ内のタブは同じグループ内の塊）。寄せた先の左隣は同じ塊のタブなので、所属は変わらない
// - ピン留めタブは動かさない（ピン留めより左には移動できないため）

/** chrome.tabGroups.TAB_GROUP_ID_NONE */
export const TAB_GROUP_ID_NONE = -1;

export type SortableTab = {
  id?: number;
  index: number;
  pinned: boolean;
  groupId: number;
  url?: string;
  pendingUrl?: string;
};

type IdentifiedTab = SortableTab & { id: number };

/** 似たタブとみなすキー。URLとして解釈できなければ、そのタブだけのキーにする */
export function similarTabKey(tab: SortableTab): string {
  const url = tab.url || tab.pendingUrl;
  const key = url ? toGroupKey(normalizeUrl(url)) : null;
  return key ?? `tab:${tab.id ?? tab.index}`;
}

/** 似たタブが隣り合うように並べる。塊は最初に出てきた順、塊の中は元の順 */
export function clusterSimilarTabs<T extends SortableTab>(tabs: readonly T[]): T[] {
  const clusters = new Map<string, T[]>();
  for (const tab of tabs) {
    const key = similarTabKey(tab);
    const cluster = clusters.get(key);
    if (cluster) {
      cluster.push(tab);
    } else {
      clusters.set(key, [tab]);
    }
  }
  return [...clusters.values()].flat();
}

export type SimilarTabMove = { tabId: number; index: number };

/**
 * 並べ替えの計画。左から順に、各タブを最終位置（ウィンドウ内の index）へ1枚ずつ動かす手順。
 * 動かすタブは常に今の位置より左へ動くので、確定済みの左側は崩れない。
 */
export type SimilarTabSortPlan = { moves: SimilarTabMove[] };

/** ウィンドウのタブから並べ替えの計画を立てる（ブラウザAPIは呼ばない） */
export function planSimilarTabSort(tabs: readonly SortableTab[]): SimilarTabSortPlan {
  const ordered = [...tabs].sort((a, b) => a.index - b.index);
  const unpinned = ordered.filter((tab) => !tab.pinned);
  // IDの無いタブがあると位置を計算できないので、何もしない
  if (!unpinned.every((tab): tab is IdentifiedTab => tab.id !== undefined)) {
    return { moves: [] };
  }
  const offset = ordered.length - unpinned.length;

  // 塊はタブグループごとに分ける（グループをまたいで寄せると所属が変わるため）
  const clusterKey = (tab: IdentifiedTab) => `${tab.groupId} ${similarTabKey(tab)}`;
  const clusters = new Map<string, IdentifiedTab[]>();
  for (const tab of unpinned) {
    clusters.set(clusterKey(tab), [...(clusters.get(clusterKey(tab)) ?? []), tab]);
  }

  // 塊の最初のタブが出てきたところで、塊の残りをその直後に並べる
  const target: number[] = [];
  const placed = new Set<number>();
  for (const tab of unpinned) {
    if (placed.has(tab.id)) {
      continue;
    }
    for (const member of clusters.get(clusterKey(tab)) ?? []) {
      target.push(member.id);
      placed.add(member.id);
    }
  }

  // 今の並びを手元で動かしながら、位置が違うタブだけを動かす手順にする
  const current = unpinned.map((tab) => tab.id);
  const moves: SimilarTabMove[] = [];
  target.forEach((tabId, i) => {
    if (current[i] === tabId) {
      return;
    }
    current.splice(current.indexOf(tabId), 1);
    current.splice(i, 0, tabId);
    moves.push({ tabId, index: offset + i });
  });
  return { moves };
}

/** 並べ替えが必要か（ポップアップの「整理する」を押せるかの判定に使う） */
export function needsSimilarTabSort(tabs: readonly SortableTab[]): boolean {
  return planSimilarTabSort(tabs).moves.length > 0;
}

// ---- 実行 ----

/** テストでモックできるよう、使うAPIだけを受け取る */
export type SimilarTabsApi = {
  tabs: Pick<typeof browser.tabs, "query" | "move" | "group" | "ungroup">;
};

export type SortSimilarTabsResult = { movedCount: number };

const RETRY_ATTEMPTS = 5;
const RETRY_DELAY_MS = 200;

/** ユーザーがタブをドラッグしている間は編集できないので、少し待って再試行する */
export async function retryWhileDragging<T>(
  action: () => Promise<T>,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await action();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (attempt >= RETRY_ATTEMPTS || !/cannot be edited right now/i.test(message)) {
        throw error;
      }
      await wait(RETRY_DELAY_MS * attempt);
    }
  }
}

/** ウィンドウの似たタブを隣り合わせに並べ替える */
export async function sortSimilarTabs(
  api: SimilarTabsApi,
  windowId: number,
  wait?: (ms: number) => Promise<void>,
): Promise<SortSimilarTabsResult> {
  const retry = <T>(action: () => Promise<T>) => retryWhileDragging(action, wait);
  const before = await api.tabs.query({ windowId });
  const { moves } = planSimilarTabSort(before);
  if (moves.length === 0) {
    return { movedCount: 0 };
  }

  for (const { tabId, index } of moves) {
    await retry(() => api.tabs.move(tabId, { windowId, index }));
  }

  // 念のため、所属が変わったタブを元のグループ（またはグループ外）に戻す
  await restoreGroupMembership(api, windowId, before, retry);

  return { movedCount: moves.length };
}

async function restoreGroupMembership(
  api: SimilarTabsApi,
  windowId: number,
  before: readonly SortableTab[],
  retry: <T>(action: () => Promise<T>) => Promise<T>,
): Promise<void> {
  const original = new Map(before.map((tab) => [tab.id, tab.groupId]));
  const after = await api.tabs.query({ windowId });
  const toUngroup: number[] = [];
  const toRegroup = new Map<number, number[]>();
  for (const tab of after) {
    const groupId = original.get(tab.id);
    if (tab.id === undefined || groupId === undefined || groupId === tab.groupId) {
      continue;
    }
    if (groupId === TAB_GROUP_ID_NONE) {
      toUngroup.push(tab.id);
    } else {
      toRegroup.set(groupId, [...(toRegroup.get(groupId) ?? []), tab.id]);
    }
  }
  if (toUngroup.length > 0) {
    await retry(() => api.tabs.ungroup(toUngroup as [number, ...number[]]));
  }
  for (const [groupId, tabIds] of toRegroup) {
    await retry(() => api.tabs.group({ groupId, tabIds: tabIds as [number, ...number[]] }));
  }
}
