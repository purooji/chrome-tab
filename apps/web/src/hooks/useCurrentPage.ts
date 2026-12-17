import { useSyncExternalStore } from "react";

/** URLの # 以降で表すページ。「プリセット」「タブの整理」はサブページを / でつなぐ */
export const PAGE_IDS = [
  "presets",
  "presets/order",
  "organize/open",
  "organize/duplicates",
  "organize/unused",
  "settings",
  "help",
] as const;

export type PageId = (typeof PAGE_IDS)[number];

const DEFAULT_PAGE: PageId = "presets";

/** 以前のURLや、サブページを省いたURLの読み替え先 */
const ALIASES: Record<string, PageId> = {
  organize: "organize/open",
};

function isPageId(value: string): value is PageId {
  return (PAGE_IDS as readonly string[]).includes(value);
}

export function getPageFromHash(hash: string): PageId {
  const id = hash.replace(/^#/, "");
  if (isPageId(id)) {
    return id;
  }
  return ALIASES[id] ?? DEFAULT_PAGE;
}

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/** URLの # 以降を見て、今どのページを表示するかを返す */
export function useCurrentPage(): PageId {
  return useSyncExternalStore(subscribe, () => getPageFromHash(window.location.hash));
}
