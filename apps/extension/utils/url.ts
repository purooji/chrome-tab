/** 重複判定用に HTTP(S) URL のutm_* とパス末尾のスラッシュを取り除き、ハッシュは保持する。 */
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

  const hash = parsed.hash;
  parsed.hash = "";
  parsed.search = "";
  const address = parsed.href.replace(/\/+$/, "");
  return `${address}${query ? `?${query}` : ""}${hash}`;
}
