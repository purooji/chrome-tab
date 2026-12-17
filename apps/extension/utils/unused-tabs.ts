/** 何日表示していなければ「未使用」とみなすか（デフォルト） */
export const DEFAULT_UNUSED_TAB_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

type Tab = {
  id?: number;
  url?: string;
  title?: string;
  active: boolean;
  pinned: boolean;
  audible?: boolean;
  pendingUrl?: string;
  /** Chromeが記録する、最後にタブを表示した時刻（epoch ms） */
  lastAccessed?: number;
};

export type UnusedTab = {
  id: number;
  url: string;
  title: string;
  lastAccessed: number;
};

/**
 * 最後に表示してから days 日以上たったタブを、閉じる候補として古い順に返す。
 * 表示中・ピン留め・音が出ているタブ、読み込み中のタブ、最後に表示した時刻が分からないタブは含めない。
 */
export function findUnusedTabs(
  tabs: readonly Tab[],
  now: number,
  days: number = DEFAULT_UNUSED_TAB_DAYS,
): UnusedTab[] {
  const cutoff = now - days * DAY_MS;
  return tabs
    .flatMap((tab) =>
      tab.id === undefined ||
      !tab.url ||
      tab.pendingUrl ||
      tab.active ||
      tab.pinned ||
      tab.audible ||
      tab.lastAccessed === undefined ||
      tab.lastAccessed > cutoff
        ? []
        : [
            {
              id: tab.id,
              url: tab.url,
              title: tab.title || tab.url,
              lastAccessed: tab.lastAccessed,
            },
          ],
    )
    .sort((left, right) => left.lastAccessed - right.lastAccessed);
}
