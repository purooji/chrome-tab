import { normalizeUrl } from "@tab-tidy/shared";

type Tab = {
  id?: number;
  url?: string;
  title?: string;
  index: number;
  active: boolean;
  pinned: boolean;
  pendingUrl?: string;
};

type DuplicateTab = {
  id: number;
  url: string;
  title: string;
  keep: boolean;
};

export type DuplicateGroup = {
  url: string;
  tabs: DuplicateTab[];
};

/** 正規化後の URL ごとにタブをまとめ、閉じる候補を判定する。 */
export function findDuplicateTabs(tabs: readonly Tab[]): DuplicateGroup[] {
  const groups = new Map<string, DuplicateTab[]>();

  for (const tab of [...tabs].sort((left, right) => left.index - right.index)) {
    if (tab.id === undefined || !tab.url || tab.pendingUrl) {
      continue;
    }

    const url = normalizeUrl(tab.url);
    const group = groups.get(url) ?? [];
    group.push({
      id: tab.id,
      url: tab.url,
      title: tab.title || tab.url,
      keep: tab.active || tab.pinned,
    });
    groups.set(url, group);
  }

  return [...groups].flatMap(([url, tabs]) => {
    const first = tabs[0];
    if (!first || tabs.length < 2) {
      return [];
    }
    // 表示中・ピン留めのタブがなければ、左端のタブを1枚残す。
    if (!tabs.some((tab) => tab.keep)) {
      first.keep = true;
    }
    return [{ url, tabs }];
  });
}
