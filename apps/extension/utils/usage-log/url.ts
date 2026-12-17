import { normalizeUrl } from "@tab-tidy/shared";

/**
 * 利用ログに保存するURL。正規化に加えて、クエリとハッシュを除く。
 * 検索語・トークン・認証コードなどを端末内にも残さず、提案からプリセット（サーバーに保存される）に
 * 入り込まないようにするため。重複タブ検出で使う normalizeUrl とは目的が違うので分けている。
 */
export function toLogUrl(url: string): string {
  const normalized = normalizeUrl(url);
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return normalized;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return normalized;
  }
  parsed.search = "";
  parsed.hash = "";
  return parsed.href.replace(/\/+$/, "");
}
