/** 重複判定用に HTTP(S) URL のハッシュ、utm_*、パス末尾のスラッシュを取り除く。 */
export function normalizeUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }

  // chrome:// などは取得した URL のまま比較する。
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return url;
  }

  // utm_* 以外のクエリは順序とエンコードを保持する。
  const query = parsed.search
    .slice(1)
    .split("&")
    .filter((parameter) => {
      const name = new URLSearchParams(parameter).keys().next().value;
      return !name?.startsWith("utm_");
    })
    .join("&");

  parsed.hash = "";
  parsed.search = "";
  const address = parsed.href.replace(/\/+$/, "");
  return query ? `${address}?${query}` : address;
}
