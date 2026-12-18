import { isProtectedSite } from "@tab-tidy/shared";
import type { DuplicateGroup } from "./duplicate-tabs";

// サイドパネルの「タブの整理」で、いつも守るサイト（一般設定）のタブを閉じる候補から外す（#90）。
// ポップアップ（tab-review.ts）・Webの「タブの整理」と同じく、共通パッケージの isProtectedSite で判定する。

type DuplicateTab = DuplicateGroup["tabs"][number];

/** いつも守るサイトのタブのID */
export function protectedTabIds(
  tabs: readonly { id: number; url: string }[],
  protectedSites: readonly string[],
): Set<number> {
  return new Set(
    tabs.filter((tab) => isProtectedSite(tab.url, protectedSites)).map((tab) => tab.id),
  );
}

/** 重複タブのうち、閉じてよいもの（残すタブ・いつも守るサイトのタブは除く） */
export function closableDuplicates(
  groups: readonly DuplicateGroup[],
  protectedSites: readonly string[],
): DuplicateTab[] {
  return groups.flatMap(({ tabs }) =>
    tabs.filter((tab) => !tab.keep && !isProtectedSite(tab.url, protectedSites)),
  );
}
