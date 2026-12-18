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
 * 同じページか。`#` から後ろ（ページ内の移動）の違いは無視し、ほかは重複の判定（normalizeUrl）と同じに比べる。
 * Webのタブの整理で、一覧を見たあとにタブのページが変わっていないかを確かめるのに使う（#88）
 */
export function isSamePage(a: string, b: string): boolean {
  const withoutHash = (url: string) => normalizeUrl(url.split("#")[0] ?? url);
  return withoutHash(a) === withoutHash(b);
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

/** サイト（ドメイン）。www. は取る（例：`https://www.github.com/a` → `github.com`）。URLとして読めなければ null */
export function siteOf(url: string): string | null {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return host || null;
  } catch {
    return null;
  }
}

/** 「いつも守るサイト」のタブか。ドメインが同じときだけ（mail.google.com を守っても google.com は守らない） */
export function isProtectedSite(url: string, protectedSites: readonly string[]): boolean {
  const site = siteOf(url);
  return site !== null && protectedSites.includes(site);
}
