import Dexie from "dexie";
import { afterEach, describe, expect, it } from "vitest";
import { createUsageLogDb } from "../utils/usage-log/db";

const NAME = "test-usage-log-upgrade";

afterEach(async () => {
  await Dexie.delete(NAME);
});

describe("利用ログのDBの移行（v1 → v2）", () => {
  it("URLからクエリを除き、同じタブで直前のレコードが閉じた時刻に開いたものをページ移動とみなす", async () => {
    const v1 = new Dexie(NAME);
    v1.version(1).stores({ tabEvents: "++id, tabId, url, domain, groupKey, openedAt, sessionId" });
    const base = { windowId: 1, domain: "x", groupKey: "x", title: "", lastActivatedAt: null };
    await v1.table("tabEvents").bulkAdd([
      {
        ...base,
        tabId: 1,
        url: "https://www.google.com/search?q=秘密",
        openedAt: 100,
        closedAt: 200,
        sessionId: "s",
        source: "opened",
      },
      {
        ...base,
        tabId: 1,
        url: "https://github.com/purooji",
        openedAt: 200,
        closedAt: null,
        sessionId: "s",
        source: "opened",
      },
      {
        ...base,
        tabId: 2,
        url: "https://example.com",
        openedAt: 200,
        closedAt: null,
        sessionId: "s",
        source: "opened",
      },
    ]);
    v1.close();

    const db = createUsageLogDb(NAME);
    const events = await db.tabEvents.orderBy("id").toArray();
    db.close();

    expect(events.map(({ url, openedBy }) => [url, openedBy])).toEqual([
      ["https://www.google.com/search", "tab"],
      ["https://github.com/purooji", "navigation"],
      ["https://example.com", "tab"],
    ]);
  });
});
