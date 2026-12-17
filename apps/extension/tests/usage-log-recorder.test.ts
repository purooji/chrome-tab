import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createUsageLogDb, type UsageLogDb } from "../utils/usage-log/db";
import { createRecorder, RETENTION_MS, type UsageLogRecorder } from "../utils/usage-log/recorder";
import { SESSION_GAP_MS, type SessionState } from "../utils/usage-log/session";

let db: UsageLogDb;
let recorder: UsageLogRecorder;
let clock: number;
let dbCount = 0;

beforeEach(() => {
  db = createUsageLogDb(`test-usage-log-${++dbCount}`);
  clock = 1_000_000;
  let sessions: SessionState = {};
  let idCount = 0;
  recorder = createRecorder({
    db,
    loadSessions: async () => sessions,
    saveSessions: async (state) => {
      sessions = state;
    },
    now: () => clock,
    createId: () => `session-${++idCount}`,
  });
});

afterEach(async () => {
  await db.delete();
});

const all = () => db.tabEvents.orderBy("id").toArray();

describe("recordUrl", () => {
  it("http/httpsのタブを正規化して記録する", async () => {
    await recorder.recordUrl({
      id: 1,
      windowId: 10,
      url: "https://github.com/purooji/chrome-tab/?utm_source=x#readme",
      title: "chrome-tab",
      active: true,
    });

    expect(await all()).toEqual([
      expect.objectContaining({
        tabId: 1,
        windowId: 10,
        url: "https://github.com/purooji/chrome-tab",
        domain: "github.com",
        groupKey: "github.com/purooji",
        title: "chrome-tab",
        openedAt: clock,
        closedAt: null,
        lastActivatedAt: clock,
        sessionId: "session-1",
        source: "opened",
      }),
    ]);
  });

  it("http/https以外は記録しない", async () => {
    await recorder.recordUrl({ id: 1, windowId: 10, url: "chrome://newtab/" });
    expect(await all()).toEqual([]);
  });

  it("バックグラウンドで開いたタブは lastActivatedAt が null", async () => {
    await recorder.recordUrl({ id: 1, windowId: 10, url: "https://example.com", active: false });
    expect((await all())[0]?.lastActivatedAt).toBeNull();
  });

  it("同じgroupKey内の移動は同じレコードのURLを更新する", async () => {
    await recorder.recordUrl({ id: 1, windowId: 10, url: "https://github.com/purooji/a" });
    await recorder.recordUrl({ id: 1, windowId: 10, url: "https://github.com/purooji/b" });

    const events = await all();
    expect(events).toHaveLength(1);
    expect(events[0]?.url).toBe("https://github.com/purooji/b");
  });

  it("別のgroupKeyへ移動したら前のレコードを閉じて新しく記録する", async () => {
    await recorder.recordUrl({ id: 1, windowId: 10, url: "https://github.com/purooji" });
    clock += 1000;
    await recorder.recordUrl({ id: 1, windowId: 10, url: "https://example.com" });

    const [first, second] = await all();
    expect(first?.closedAt).toBe(clock);
    expect(second).toMatchObject({ groupKey: "example.com", closedAt: null });
  });

  it("http/https以外へ移動したら前のレコードを閉じる", async () => {
    await recorder.recordUrl({ id: 1, windowId: 10, url: "https://example.com" });
    await recorder.recordUrl({ id: 1, windowId: 10, url: "chrome://settings/" });

    const events = await all();
    expect(events).toHaveLength(1);
    expect(events[0]?.closedAt).toBe(clock);
  });

  it("同じウィンドウで5分以内に開いたタブは同じセッション、超えたら別セッション", async () => {
    await recorder.recordUrl({ id: 1, windowId: 10, url: "https://a.example" });
    clock += SESSION_GAP_MS;
    await recorder.recordUrl({ id: 2, windowId: 10, url: "https://b.example" });
    clock += SESSION_GAP_MS + 1;
    await recorder.recordUrl({ id: 3, windowId: 10, url: "https://c.example" });

    expect((await all()).map((event) => event.sessionId)).toEqual([
      "session-1",
      "session-1",
      "session-2",
    ]);
  });
});

describe("タブの状態変化", () => {
  beforeEach(async () => {
    await recorder.recordUrl({ id: 1, windowId: 10, url: "https://example.com", title: "old" });
  });

  it("タイトルを更新する", async () => {
    await recorder.recordTitle(1, "new");
    expect((await all())[0]?.title).toBe("new");
  });

  it("アクティブになった時刻を記録する", async () => {
    clock += 5000;
    await recorder.recordActivated(1);
    expect((await all())[0]?.lastActivatedAt).toBe(clock);
  });

  it("閉じた時刻を記録する", async () => {
    clock += 5000;
    await recorder.recordClosed(1);
    expect((await all())[0]?.closedAt).toBe(clock);
  });

  it("閉じたあとのイベントは閉じたレコードを変更しない", async () => {
    await recorder.recordClosed(1);
    clock += 5000;
    await recorder.recordActivated(1);
    expect((await all())[0]?.lastActivatedAt).toBeNull();
  });

  it("タブIDが差し替わったら記録を引き継ぐ", async () => {
    await recorder.recordReplaced(2, 1);
    await recorder.recordClosed(2);
    expect((await all())[0]).toMatchObject({ tabId: 2, closedAt: clock });
  });
});

describe("syncOpenTabs", () => {
  it("ブラウザ起動時は開いたままの記録をすべて閉じ、今のタブをsnapshotとして取り込む", async () => {
    await recorder.recordUrl({ id: 1, windowId: 10, url: "https://old.example" });
    clock += 1000;
    await recorder.recordActivated(1);
    const lastSeen = clock;
    clock += 60_000;

    // 再起動後に偶然同じタブIDが振られても、別のタブとして扱う
    await recorder.syncOpenTabs(
      [
        { id: 1, windowId: 20, url: "https://a.example" },
        { id: 2, windowId: 20, url: "https://b.example" },
        { id: 3, windowId: 20, url: "chrome://newtab/" },
      ],
      true,
    );

    const [old, a, b] = await all();
    expect(old?.closedAt).toBe(lastSeen);
    expect(a).toMatchObject({ tabId: 1, source: "snapshot", closedAt: null });
    expect(b).toMatchObject({ tabId: 2, source: "snapshot", sessionId: a?.sessionId });
    expect(await db.tabEvents.count()).toBe(3);
  });

  it("インストール・更新時は存在するタブの記録を続け、消えたタブの記録だけ閉じる", async () => {
    await recorder.recordUrl({ id: 1, windowId: 10, url: "https://keep.example" });
    await recorder.recordUrl({ id: 2, windowId: 10, url: "https://gone.example" });

    await recorder.syncOpenTabs([{ id: 1, windowId: 10, url: "https://keep.example" }], false);

    const [keep, gone] = await all();
    expect(keep?.closedAt).toBeNull();
    expect(gone?.closedAt).not.toBeNull();
    expect(await db.tabEvents.count()).toBe(2);
  });
});

describe("deleteExpired", () => {
  it("保持期間を過ぎた閉じ済みレコードだけを削除する", async () => {
    await recorder.recordUrl({ id: 1, windowId: 10, url: "https://expired.example" });
    await recorder.recordClosed(1);
    await recorder.recordUrl({ id: 2, windowId: 10, url: "https://still-open.example" });
    clock += RETENTION_MS + 1;
    await recorder.recordUrl({ id: 3, windowId: 10, url: "https://recent.example" });

    expect(await recorder.deleteExpired()).toBe(1);
    expect((await all()).map((event) => event.tabId)).toEqual([2, 3]);
  });
});
