import { normalizeUrl, toGroupKey } from "@tab-tidy/shared";
import type { browser } from "wxt/browser";

// 似たタブ（同じ groupKey = ホスト名＋パスの先頭1階層）を隣り合わせに並べ替える（#7）。
//
// - ピン留めタブは動かさない（ピン留めより左には移動できないため）
// - タブグループの所属は変えない。グループの中は中だけで並べ替え、グループに入っていないタブは
//   最初にグループ外のタブがあった位置にまとめて並べる
// - 似たタブの塊は、最初に出てきた順に並べ、塊の中では元の順番を保つ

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

export type SimilarTabSortPlan = {
  /** グループに入っていないタブの並べ替え後の順番（変更が無ければ null） */
  ungrouped: { ids: number[]; index: number } | null;
  /** タブグループごとの並べ替え後の順番（変更があるグループだけ） */
  groups: { groupId: number; ids: number[] }[];
  /** 位置が変わるタブの数 */
  movedCount: number;
};

/** ウィンドウのタブから並べ替えの計画を立てる（ブラウザAPIは呼ばない） */
export function planSimilarTabSort(tabs: readonly SortableTab[]): SimilarTabSortPlan {
  const sorted = tabs
    .filter((tab): tab is IdentifiedTab => tab.id !== undefined && !tab.pinned)
    .sort((a, b) => a.index - b.index);

  let movedCount = 0;
  const countMoved = (before: readonly IdentifiedTab[], after: readonly IdentifiedTab[]) => {
    movedCount += after.filter((tab, i) => tab.id !== before[i]?.id).length;
  };

  const ungroupedTabs = sorted.filter((tab) => tab.groupId === TAB_GROUP_ID_NONE);
  const clusteredUngrouped = clusterSimilarTabs(ungroupedTabs);
  // グループ外のタブがグループをはさんで散らばっていれば、まとめるだけでも位置が変わる
  const firstUngrouped = ungroupedTabs[0];
  const scattered = ungroupedTabs.some(
    (tab, i) => firstUngrouped !== undefined && tab.index !== firstUngrouped.index + i,
  );
  let ungrouped: SimilarTabSortPlan["ungrouped"] = null;
  if (firstUngrouped && (scattered || !sameOrder(ungroupedTabs, clusteredUngrouped))) {
    ungrouped = { ids: clusteredUngrouped.map((tab) => tab.id), index: firstUngrouped.index };
    // 並べ替え後に位置（index）が変わるタブを数える
    movedCount += clusteredUngrouped.filter(
      (tab, i) => tab.index !== firstUngrouped.index + i,
    ).length;
  }

  const groups: SimilarTabSortPlan["groups"] = [];
  for (const groupId of new Set(sorted.map((tab) => tab.groupId))) {
    if (groupId === TAB_GROUP_ID_NONE) {
      continue;
    }
    const groupTabs = sorted.filter((tab) => tab.groupId === groupId);
    const clustered = clusterSimilarTabs(groupTabs);
    if (!sameOrder(groupTabs, clustered)) {
      groups.push({ groupId, ids: clustered.map((tab) => tab.id) });
      countMoved(groupTabs, clustered);
    }
  }

  return { ungrouped, groups, movedCount };
}

/** 並べ替えが必要か（ポップアップの「整理する」を押せるかの判定に使う） */
export function needsSimilarTabSort(tabs: readonly SortableTab[]): boolean {
  const plan = planSimilarTabSort(tabs);
  return plan.ungrouped !== null || plan.groups.length > 0;
}

function sameOrder(a: readonly IdentifiedTab[], b: readonly IdentifiedTab[]): boolean {
  return a.length === b.length && a.every((tab, i) => tab.id === b[i]?.id);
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
  const plan = planSimilarTabSort(before);
  if (plan.ungrouped === null && plan.groups.length === 0) {
    return { movedCount: 0 };
  }

  // 1. グループ外のタブを、最初にグループ外のタブがあった位置にまとめて並べる。
  //    グループの境目に置くだけなので、グループには入らない（入った場合は 3. で戻す）
  const { ungrouped } = plan;
  if (ungrouped) {
    await retry(() => api.tabs.move(ungrouped.ids, { windowId, index: ungrouped.index }));
  }

  // 2. グループの中だけで並べ替える。1. で位置がずれるので、最新の位置を取り直す
  for (const { groupId, ids } of plan.groups) {
    const current = await api.tabs.query({ windowId });
    const start = Math.min(
      ...current.filter((tab) => tab.groupId === groupId).map((tab) => tab.index),
    );
    if (Number.isFinite(start)) {
      await retry(() => api.tabs.move(ids, { windowId, index: start }));
    }
  }

  // 3. 念のため、所属が変わったタブを元のグループ（またはグループ外）に戻す
  await restoreGroupMembership(api, windowId, before, retry);

  return { movedCount: plan.movedCount };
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
