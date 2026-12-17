import Dexie, { type EntityTable } from "dexie";

// 利用ログ。端末外（Supabase・PostHog等）には一切送らない（docs/local-log-design.md）。
// 1レコード = 1つのタブで1つのページ（groupKey）を開いていた期間。
export type TabEvent = {
  id: number;
  /** ブラウザを再起動すると振り直されるため、開いている間の照合にだけ使う */
  tabId: number;
  windowId: number;
  /** normalizeUrl 済みのURL */
  url: string;
  domain: string;
  groupKey: string;
  title: string;
  openedAt: number;
  /** 開いている間は null */
  closedAt: number | null;
  /** 最後にアクティブになった時刻。一度も表示されていなければ null */
  lastActivatedAt: number | null;
  /** 同じウィンドウで短時間に開かれたタブ群をまとめるID（session.ts） */
  sessionId: string;
  /**
   * opened: 記録中に開かれた / snapshot: 起動・インストール時に既に開いていたタブを取り込んだもの。
   * snapshot はまとめて取り込まれるため、提案機能の共起集計からは除外する想定。
   */
  source: "opened" | "snapshot";
};

export type UsageLogDb = Dexie & {
  tabEvents: EntityTable<TabEvent, "id">;
};

export function createUsageLogDb(name = "tab-tidy-usage-log"): UsageLogDb {
  const db = new Dexie(name) as UsageLogDb;
  db.version(1).stores({
    tabEvents: "++id, tabId, url, domain, groupKey, openedAt, sessionId",
  });
  return db;
}
