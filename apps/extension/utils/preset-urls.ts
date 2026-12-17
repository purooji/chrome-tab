import { isAllowedTabUrl } from "@tab-tidy/shared";

// タブとして開けるURL（http/https）と、開けないため除外するURLに振り分ける
export function partitionPresetUrls(urls: readonly string[]): {
  openable: string[];
  skipped: string[];
} {
  const openable: string[] = [];
  const skipped: string[] = [];
  for (const url of urls) {
    (isAllowedTabUrl(url) ? openable : skipped).push(url);
  }
  return { openable, skipped };
}
