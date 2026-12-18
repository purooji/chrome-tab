// サイトのファビコン（#102）。拡張機能のポップアップ・サイドパネルと、Webのタブの整理で使う。
// Chromeがタブごとに覚えている favIconUrl をそのまま使い、新しい権限やファビコン用の外部サービスは使わない。

/** これより長いファビコン（data: のURL）は使わない。Webに送るメッセージが大きくなりすぎないように */
export const MAX_FAVICON_URL_LENGTH = 20_000;

/**
 * 画面に出せるファビコンのURLだけを返す。使えないときは undefined（頭文字を出す）。
 * http / https と data:image だけを使う（chrome:// などは拡張機能やWebのページから読めない）
 */
export function usableFaviconUrl(url: string | undefined): string | undefined {
  if (!url || url.length > MAX_FAVICON_URL_LENGTH) return undefined;
  return /^(https?:\/\/|data:image\/)/i.test(url) ? url : undefined;
}

/** ファビコンが無い・読めないときに出す、サイトの頭文字（www. は除く） */
export function siteInitial(url: string): string {
  try {
    return (
      new URL(url).hostname
        .replace(/^www\./, "")
        .charAt(0)
        .toUpperCase() || "?"
    );
  } catch {
    return "?";
  }
}
