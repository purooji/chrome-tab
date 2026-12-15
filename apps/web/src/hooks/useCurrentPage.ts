import { useSyncExternalStore } from "react";

export type PageId = "presets" | "organize";

const DEFAULT_PAGE: PageId = "presets";

export function getPageFromHash(hash: string): PageId {
  const id = hash.replace(/^#/, "");
  return id === "presets" || id === "organize" ? id : DEFAULT_PAGE;
}

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/** URLの # 以降を見て、今どのページを表示するかを返す */
export function useCurrentPage(): PageId {
  return useSyncExternalStore(subscribe, () => getPageFromHash(window.location.hash));
}
