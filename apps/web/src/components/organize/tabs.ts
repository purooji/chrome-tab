import { DEFAULT_UNUSED_TAB_DAYS, normalizeUrl } from "@tab-tidy/shared";
import { hostOf } from "../presets/site";
import type { DuplicateGroup, OpenTab, SiteGroup } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

const byRecent = (a: OpenTab, b: OpenTab) => b.lastViewedAt - a.lastViewedAt;

export type ProtectionRules = {
  /** いつも守るサイト（ドメイン） */
  sites: readonly string[];
};

/** 整理しても閉じないタブかどうか */
export function isProtected(tab: OpenTab, rules: ProtectionRules): boolean {
  return Boolean(tab.pinned) || rules.sites.includes(hostOf(tab.url));
}

/** 同じページ（URLの末尾の / や utm_* の違いは同じとみなす）が2つ以上開いているものをまとめる */
export function findDuplicateGroups(tabs: readonly OpenTab[]): DuplicateGroup[] {
  const groups = new Map<string, OpenTab[]>();
  for (const tab of tabs) {
    const key = normalizeUrl(tab.url);
    groups.set(key, [...(groups.get(key) ?? []), tab]);
  }
  return [...groups.entries()]
    .filter(([, group]) => group.length > 1)
    .map(([key, group]) => {
      const sorted = [...group].sort(byRecent);
      return { key, title: sorted[0]?.title ?? key, tabs: sorted };
    })
    .sort((a, b) => b.tabs.length - a.tabs.length);
}

/** 重複のうち、閉じる候補（いちばん最近見たタブ以外） */
export function duplicateCloseCandidates(groups: readonly DuplicateGroup[]): OpenTab[] {
  return groups.flatMap((group) => group.tabs.slice(1));
}

/** 見ていない日数（切り捨て） */
export function daysSince(time: number, now: number): number {
  return Math.floor((now - time) / DAY_MS);
}

/** days 日以上見ていないタブを、見ていない期間の長い順に返す（days は一般設定の日数） */
export function findUnusedTabs(
  tabs: readonly OpenTab[],
  now: number,
  days: number = DEFAULT_UNUSED_TAB_DAYS,
): OpenTab[] {
  return tabs
    .filter((tab) => daysSince(tab.lastViewedAt, now) >= days)
    .sort((a, b) => a.lastViewedAt - b.lastViewedAt);
}

/** サイトごとにまとめる。タブの多いサイトから、同じ数なら最近見たサイトから並べる */
export function groupBySite(tabs: readonly OpenTab[]): SiteGroup[] {
  const groups = new Map<string, OpenTab[]>();
  for (const tab of tabs) {
    const host = hostOf(tab.url);
    groups.set(host, [...(groups.get(host) ?? []), tab]);
  }
  return [...groups.entries()]
    .map(([host, group]) => ({ host, tabs: [...group].sort(byRecent) }))
    .sort(
      (a, b) =>
        b.tabs.length - a.tabs.length ||
        (b.tabs[0]?.lastViewedAt ?? 0) - (a.tabs[0]?.lastViewedAt ?? 0),
    );
}

/** 最近見た順に並べる */
export function sortByRecent(tabs: readonly OpenTab[]): OpenTab[] {
  return [...tabs].sort(byRecent);
}

/** タイトルかURLに、検索した文字が入っているタブだけにする（大文字・小文字は区別しない） */
export function filterTabs(tabs: readonly OpenTab[], query: string): OpenTab[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...tabs];
  return tabs.filter(
    (tab) => tab.title.toLowerCase().includes(q) || tab.url.toLowerCase().includes(q),
  );
}

/** 「今日 10:42」「昨日 18:36」「8日前」のように、最後に見た時刻を短く書く */
export function formatLastViewed(time: number, now: number): string {
  const date = new Date(time);
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const hhmm = `${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`;
  if (time >= startOfToday.getTime()) return `今日 ${hhmm}`;
  if (time >= startOfToday.getTime() - DAY_MS) return `昨日 ${hhmm}`;
  return `${Math.max(daysSince(time, now), 2)}日前`;
}

/** 「いつも守るサイト」に入れる文字（URLでもドメインでもよい）からドメインを取り出す。読めなければ null */
export function toSiteHost(input: string): string | null {
  const value = input.trim().toLowerCase();
  if (!value) return null;
  try {
    const url = new URL(value.includes("://") ? value : `https://${value}`);
    const host = url.hostname.replace(/^www\./, "");
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : null;
  } catch {
    return null;
  }
}

/**
 * 開いているタブの「守る」で、いつも守るサイトに入れるドメイン。
 * http / https のページで、「＋ サイトを追加」でも入れられるドメインのときだけ。ほかは null（守れない）
 */
export function protectableSiteOf(url: string): string | null {
  try {
    const { protocol } = new URL(url);
    if (protocol !== "http:" && protocol !== "https:") return null;
  } catch {
    return null;
  }
  return toSiteHost(url);
}

/**
 * サイドバーと上のカードに出す件数。重複・見ていないタブは、閉じる候補の数（守っているタブは数えない。
 * ポップアップの「重複を削除」「未使用を削除」と同じ数え方）
 */
export function countTabs(
  tabs: readonly OpenTab[],
  now: number,
  days: number = DEFAULT_UNUSED_TAB_DAYS,
  rules: ProtectionRules = { sites: [] },
) {
  const closable = (list: readonly OpenTab[]) =>
    list.filter((tab) => !isProtected(tab, rules)).length;
  return {
    open: tabs.length,
    duplicates: closable(duplicateCloseCandidates(findDuplicateGroups(tabs))),
    unused: closable(findUnusedTabs(tabs, now, days)),
  };
}
