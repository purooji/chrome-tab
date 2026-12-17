import { DEFAULT_UNUSED_TAB_DAYS } from "@tab-tidy/shared";

/** 何日表示していなければ「未使用」とみなすか（はじめの値。一般設定で変えられる） */
export { DEFAULT_UNUSED_TAB_DAYS };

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

/**
 * 最後に表示してからの時間を「12日前」「3時間前」「5分前」のように表す。
 * 確認ダイアログで、閉じてよいか判断する材料にする
 */
export function formatSinceLastAccess(lastAccessed: number, now: number): string {
  const minutes = Math.max(0, Math.floor((now - lastAccessed) / 60_000));
  if (minutes < 1) return "たった今";
  if (minutes < 60) return `${minutes}分前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}時間前`;
  return `${Math.floor(hours / 24)}日前`;
}
