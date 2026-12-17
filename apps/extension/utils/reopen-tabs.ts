import type { browser } from "wxt/browser";

// 閉じたタブを「元に戻す」ための記録と、開き直す処理（#69）

/** chrome.tabGroups.TAB_GROUP_ID_NONE */
const TAB_GROUP_ID_NONE = -1;

export type ClosedTab = {
  url: string;
  windowId: number;
  index: number;
  groupId: number;
};

type TabLike = {
  url?: string;
  windowId?: number;
  index: number;
  groupId?: number;
};

/** 閉じる前のタブから、開き直すのに要る情報だけを取り出す */
export function snapshotTabs(tabs: readonly TabLike[]): ClosedTab[] {
  return tabs.flatMap((tab) =>
    tab.url && tab.windowId !== undefined
      ? [
          {
            url: tab.url,
            windowId: tab.windowId,
            index: tab.index,
            groupId: tab.groupId ?? TAB_GROUP_ID_NONE,
          },
        ]
      : [],
  );
}

// テストでモックできるよう、使うAPIだけを受け取る
export type ReopenTabsApi = {
  tabs: Pick<typeof browser.tabs, "create" | "group">;
};

/**
 * 閉じたタブを、元のウィンドウの元の位置に開き直す。
 * 左のタブから順に開けば、閉じる前と同じ並びに戻る。元がタブグループの中なら、同じグループに戻す
 * （グループが無くなっていたら、グループの外に置く）
 */
export async function reopenTabs(api: ReopenTabsApi, closed: readonly ClosedTab[]): Promise<void> {
  const ordered = [...closed].sort((a, b) => a.windowId - b.windowId || a.index - b.index);
  for (const tab of ordered) {
    const created = await api.tabs.create({
      url: tab.url,
      windowId: tab.windowId,
      index: tab.index,
      active: false,
    });
    if (tab.groupId !== TAB_GROUP_ID_NONE && created?.id !== undefined) {
      await api.tabs.group({ groupId: tab.groupId, tabIds: created.id }).catch(() => undefined);
    }
  }
}
