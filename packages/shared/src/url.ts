// URLの正規化とグルーピング。拡張機能の重複タブ検出（#6）・類似タブ判定（#7）・利用ログ（#42）で共用する。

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

/**
 * 「同じ作業のタブ」とみなす単位。ホスト名＋パスの先頭1階層（例：`github.com/purooji`）。
 * パスが無ければホスト名のみ。URLとして解釈できなければ null。
 */
export function toGroupKey(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const firstSegment = parsed.pathname.split("/").find((segment) => segment !== "");
  return firstSegment ? `${parsed.hostname}/${firstSegment}` : parsed.hostname;
}
