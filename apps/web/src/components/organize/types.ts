/** 見た目の色分け。brand=緑、danger=赤、warning=茶 */
export type Tone = "brand" | "danger" | "warning";

export type SiteKind = "doc" | "class" | "web" | "more";

/** モック用の仮の形。機能をつなぐとき（#6, #7）に見直す */
export type PreviewItem = {
  id: string;
  kind: SiteKind;
  title: string;
  domain?: string;
};

export type TabItem = {
  id: string;
  kind: SiteKind;
  title: string;
  url: string;
  lastAccess: string;
  openDays: number;
  duplicated?: boolean;
  unusedDays?: number;
  selected?: boolean;
};

export type TabGroup = {
  domain: string;
  tabs: TabItem[];
};
