/** URLからドメインを取り出す（先頭の www. は省く）。URLとして読めないときはそのまま返す */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

// サイトのアイコンの色。同じドメインはいつも同じ色になるよう、ドメインから決める
const TONES = [
  "bg-brand-soft text-brand",
  "bg-doc-soft text-doc",
  "bg-web-soft text-web",
  "bg-warning-soft text-warning",
] as const;

export function siteTone(host: string): string {
  let hash = 0;
  for (const char of host) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return TONES[hash % TONES.length] ?? TONES[0];
}
