import { isProtectedSite, usableFaviconUrl } from "@tab-tidy/shared";
import type { browser } from "wxt/browser";
import { findDuplicateTabs } from "./duplicate-tabs";
import { findUnusedTabs } from "./unused-tabs";

/** 閉じる前に確認するタブの種類（ポップアップの「重複を削除」「未使用を削除」） */
export type ReviewKind = "duplicates" | "unused";

export type ReviewCandidate = {
  id: number;
  url: string;
  title: string;
  /** 未使用の候補だけが持つ、最後に表示した時刻（epoch ms） */
  lastAccessed?: number;
  /** サイトのファビコン（#102）。確認ダイアログに出す */
  favIconUrl?: string;
};

/** 確認ダイアログに出している候補。種類と候補は必ず一緒に持つ（別々だと照合の仕方を取り違える） */
export type TabReview = {
  kind: ReviewKind;
  candidates: ReviewCandidate[];
  /** 未使用とみなす日数（一般設定）。閉じる直前に集め直すときも同じ日数を使う */
  unusedDays?: number;
  /** いつも守るサイト（一般設定）。閉じる直前に集め直すときも同じサイトを守る */
  protectedSites?: readonly string[];
};

/** メッセージに使う、種類ごとの呼び名 */
export const REVIEW_NOUNS: Record<ReviewKind, string> = {
  duplicates: "重複タブ",
  unused: "未使用のタブ",
};

/** テストでモックできるよう、使うAPIだけを受け取る */
export type TabReviewApi = {
  tabs: Pick<typeof browser.tabs, "query" | "remove">;
};

type ReviewableTab = Parameters<typeof findDuplicateTabs>[0][number] &
  Parameters<typeof findUnusedTabs>[0][number] & { favIconUrl?: string };

/** タブの一覧から、閉じる候補を選ぶ。いつも守るサイトのタブは候補に入れない（#85） */
export function selectReviewCandidates(
  tabs: readonly ReviewableTab[],
  kind: ReviewKind,
  now: number,
  unusedDays?: number,
  protectedSites: readonly string[] = [],
): ReviewCandidate[] {
  const candidates: ReviewCandidate[] =
    kind === "unused"
      ? findUnusedTabs(tabs, now, unusedDays)
      : findDuplicateTabs(tabs).flatMap(({ tabs: group }) =>
          group.filter((tab) => !tab.keep).map(({ id, url, title }) => ({ id, url, title })),
        );
  const favicons = new Map(tabs.map((tab) => [tab.id, usableFaviconUrl(tab.favIconUrl)]));
  return candidates
    .filter(({ url }) => !isProtectedSite(url, protectedSites))
    .map((candidate) => {
      const favIconUrl = favicons.get(candidate.id);
      return favIconUrl ? { ...candidate, favIconUrl } : candidate;
    });
}

/** 今のウィンドウから、閉じる候補を集める */
export async function findReviewCandidates(
  api: TabReviewApi,
  kind: ReviewKind,
  now: number,
  unusedDays?: number,
  protectedSites: readonly string[] = [],
): Promise<ReviewCandidate[]> {
  const tabs = await api.tabs.query({ currentWindow: true });
  return selectReviewCandidates(tabs, kind, now, unusedDays, protectedSites);
}

export type CloseReviewedTabsResult =
  | { status: "closed"; count: number }
  /** 確認している間にタブの状態が変わったので、何も閉じていない。新しい候補で選び直してもらう */
  | { status: "changed"; review: TabReview; selectedIds: Set<number> };

/**
 * 確認ダイアログで選んだ候補を閉じる。
 * 閉じる直前に同じ種類の候補を集め直し、選んだタブが1つでも候補から外れていたり
 * URLが変わっていたりしたら、何も閉じずに "changed" を返す。
 */
export async function closeReviewedTabs(
  api: TabReviewApi,
  review: TabReview,
  selectedIds: ReadonlySet<number>,
  now: number,
): Promise<CloseReviewedTabsResult> {
  const selected = review.candidates.filter(({ id }) => selectedIds.has(id));
  if (selected.length === 0) {
    return { status: "closed", count: 0 };
  }

  const latest = await findReviewCandidates(
    api,
    review.kind,
    now,
    review.unusedDays,
    review.protectedSites,
  );
  const latestUrls = new Map(latest.map(({ id, url }) => [id, url]));
  const stillEligible = selected.filter(({ id, url }) => latestUrls.get(id) === url);
  if (stillEligible.length !== selected.length) {
    return {
      status: "changed",
      review: { ...review, candidates: latest },
      selectedIds: new Set(stillEligible.map(({ id }) => id)),
    };
  }

  const ids = stillEligible.map(({ id }) => id);
  await api.tabs.remove(ids);
  return { status: "closed", count: ids.length };
}
