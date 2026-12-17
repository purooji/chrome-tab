import Dexie, { type EntityTable } from "dexie";
import { toLogUrl } from "./url";

// 利用ログ。端末外（Supabase・PostHog等）には一切送らない（docs/local-log-design.md）。
// 1レコード = 1つのタブで1つのページ（正規化したURL）を開いていた期間。
export type TabEvent = {
  id: number;
  /** ブラウザを再起動すると振り直されるため、開いている間の照合にだけ使う */
  tabId: number;
  windowId: number;
  /**
   * toLogUrl 済みのURL（normalizeUrl したうえでクエリとハッシュも除く）。
   * 検索語やトークンを残さないため。提案からプリセットとしてサーバーに保存されうる
   */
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
  /**
   * tab: 新しいタブ（またはhttp/https以外のページから）で開いた
   * navigation: 同じタブで別のページから移ってきた。提案の「一緒に開いた」の集計には使わない
   */
  openedBy: "tab" | "navigation";
};

export type UsageLogDb = Dexie & {
  tabEvents: EntityTable<TabEvent, "id">;
};

export function createUsageLogDb(name = "tab-tidy-usage-log"): UsageLogDb {
  const db = new Dexie(name) as UsageLogDb;
  db.version(1).stores({
    tabEvents: "++id, tabId, url, domain, groupKey, openedAt, sessionId",
  });
  // v2: openedBy を追加し、URLからクエリを除く。インデックスは変えない
  db.version(2)
    .stores({
      tabEvents: "++id, tabId, url, domain, groupKey, openedAt, sessionId",
    })
    .upgrade(async (tx) => {
      const events = await tx.table<TabEvent, number>("tabEvents").toArray();
      // 同じタブの前のレコードが、このレコードを開いた時刻に閉じていれば、ページ移動とみなす
      const closedAtByTab = new Set(
        events
          .filter((event) => event.closedAt !== null)
          .map((event) => `${event.tabId}:${event.closedAt}`),
      );
      await tx
        .table<TabEvent, number>("tabEvents")
        .toCollection()
        .modify((event) => {
          event.url = toLogUrl(event.url);
          event.openedBy = closedAtByTab.has(`${event.tabId}:${event.openedAt}`)
            ? "navigation"
            : "tab";
        });
    });
  return db;
}
