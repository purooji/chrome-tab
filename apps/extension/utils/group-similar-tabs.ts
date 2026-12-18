import type { browser } from "wxt/browser";
import {
  needsSimilarTabSort,
  retryWhileDragging,
  type SimilarTabsApi,
  type SortableTab,
  similarTabKey,
  sortSimilarTabs,
  TAB_GROUP_ID_NONE,
} from "./similar-tabs";

// 似たタブを並べたあと、同じサイトのタブをタブグループにまとめる（#92、一般設定でオンのときだけ）。
//
// - まとめるのは、ピン留めでもタブグループの中でもないタブだけ（すでにあるグループは動かさない）
// - 同じサイト（similarTabKey と同じ。www. は除く）のタブが2つ以上あるときだけ、1つのグループにする
// - グループを作る tabs.group は tabs の権限で使える。名前（サイト名）を付ける tabGroups.update は
//   tabGroups の権限がある版だけ（ストア向けの版では名前の無いグループになる）

export type SimilarTabGroupPlan = {
  /** グループの名前にするサイト（例：github.com） */
  site: string;
  /** まとめるタブ（左から順。2つ以上） */
  tabIds: [number, ...number[]];
};

/** まとめるグループを決める（ブラウザAPIは呼ばない）。左にあるサイトから順 */
export function planSimilarTabGroups(tabs: readonly SortableTab[]): SimilarTabGroupPlan[] {
  const plans = new Map<string, number[]>();
  for (const tab of [...tabs].sort((a, b) => a.index - b.index)) {
    if (tab.id === undefined || tab.pinned || tab.groupId !== TAB_GROUP_ID_NONE) continue;
    const site = similarTabKey(tab);
    // サイトが分からないタブ（similarTabKey が tab:〜 を返す）はまとめない
    if (site.startsWith("tab:")) continue;
    plans.set(site, [...(plans.get(site) ?? []), tab.id]);
  }
  return [...plans].flatMap(([site, tabIds]) => {
    const [first, ...rest] = tabIds;
    return first !== undefined && rest.length > 0 ? [{ site, tabIds: [first, ...rest] }] : [];
  });
}

/** 「整理する」でやることがあるか（並べ替えか、グループにまとめるか） */
export function needsSimilarTabOrganize(tabs: readonly SortableTab[], group: boolean): boolean {
  return needsSimilarTabSort(tabs) || (group && planSimilarTabGroups(tabs).length > 0);
}

export type SimilarTabGroupsApi = SimilarTabsApi & {
  tabs: Pick<typeof browser.tabs, "query" | "move" | "group">;
  /** tabGroups の権限が無い版では無い */
  tabGroups?: Pick<typeof browser.tabGroups, "update">;
};

/** 同じサイトのタブをグループにまとめる。作ったグループの数を返す */
export async function groupSimilarTabs(
  api: SimilarTabGroupsApi,
  windowId: number,
  wait?: (ms: number) => Promise<void>,
): Promise<number> {
  const plans = planSimilarTabGroups(await api.tabs.query({ windowId }));
  for (const { site, tabIds } of plans) {
    const groupId = await retryWhileDragging(
      () => api.tabs.group({ tabIds, createProperties: { windowId } }),
      wait,
    );
    // 名前が付けられなくても、グループはできているので失敗にしない
    await api.tabGroups?.update(groupId, { title: site }).catch((error: unknown) => {
      console.warn("グループに名前を付けられませんでした。", error);
    });
  }
  return plans.length;
}

/**
 * 似たタブを並べ替え、group が true なら同じサイトのタブをグループにまとめる
 * （ポップアップの「整理する」・Webの「似たタブを並べる」）。作ったグループの数を返す
 */
export async function organizeSimilarTabs(
  api: SimilarTabGroupsApi,
  windowId: number,
  group: boolean,
  wait?: (ms: number) => Promise<void>,
): Promise<number> {
  await sortSimilarTabs(api, windowId, wait);
  return group ? groupSimilarTabs(api, windowId, wait) : 0;
}
