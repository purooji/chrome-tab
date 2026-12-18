import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { handleExternalMessage } from "../utils/external-messages";
import type { OrganizeTabsApi } from "../utils/organize-tabs";
import { getDismissedSuggestionIds } from "../utils/preset-suggestion-store";
import { loadSettings } from "../utils/settings-store";
import { createUsageLogDb, type TabEvent, type UsageLogDb } from "../utils/usage-log/db";

// テストは開発ビルドではない（ストア向けの版と同じ）ので、公開したWebアプリから送る
const WEB = {
  origin: "https://chrome-tab-psi.vercel.app",
  url: "https://chrome-tab-psi.vercel.app/presets",
};

let db: UsageLogDb;
let dbCount = 0;

beforeEach(async () => {
  fakeBrowser.reset();
  db = createUsageLogDb(`test-external-${++dbCount}`);
  // a.example と b.example を3回一緒に開いた
  const events: Omit<TabEvent, "id">[] = [];
  for (let i = 0; i < 3; i++) {
    for (const host of ["a.example", "b.example"]) {
      events.push({
        tabId: 1,
        windowId: 1,
        url: `https://${host}`,
        domain: host,
        groupKey: host,
        title: "",
        openedAt: i * 1000,
        closedAt: null,
        lastActivatedAt: null,
        sessionId: `s-${i}`,
        source: "opened",
        openedBy: "tab",
      });
    }
  }
  await db.tabEvents.bulkAdd(events);
});

afterEach(async () => {
  await db.delete();
});

describe("handleExternalMessage", () => {
  it("Webアプリからの要求に、計算済みの候補を返す", async () => {
    const response = await handleExternalMessage(
      { type: "get-preset-suggestions", existingPresets: [] },
      WEB,
      db,
    );
    expect(response).toEqual({
      ok: true,
      suggestions: [
        expect.objectContaining({
          name: "a.example + b.example",
          urls: ["https://a.example", "https://b.example"],
          support: 3,
        }),
      ],
    });
  });

  it("登録済みのプリセットと重なる候補は返さない", async () => {
    const response = await handleExternalMessage(
      {
        type: "get-preset-suggestions",
        existingPresets: [{ urls: ["https://a.example", "https://b.example"] }],
      },
      WEB,
      db,
    );
    expect(response).toEqual({ ok: true, suggestions: [] });
  });

  it("非表示にした候補は次から返さない", async () => {
    const id = "a.example b.example";
    expect(await handleExternalMessage({ type: "dismiss-preset-suggestion", id }, WEB, db)).toEqual(
      { ok: true },
    );
    expect(await getDismissedSuggestionIds()).toEqual([id]);

    const response = await handleExternalMessage(
      { type: "get-preset-suggestions", existingPresets: [] },
      WEB,
      db,
    );
    expect(response).toEqual({ ok: true, suggestions: [] });
  });

  it("一般設定を読む（保存前は、はじめの値）", async () => {
    expect(await handleExternalMessage({ type: "get-settings" }, WEB, db)).toEqual({
      ok: true,
      settings: { unusedTabDays: 7, protectedSites: [], groupSimilarTabs: false, viewMinutes: 1 },
    });
  });

  it("一般設定を変えると保存され、次に読むと変えた値が返る", async () => {
    expect(
      await handleExternalMessage(
        { type: "update-settings", settings: { unusedTabDays: 14 } },
        WEB,
        db,
      ),
    ).toEqual({
      ok: true,
      settings: { unusedTabDays: 14, protectedSites: [], groupSimilarTabs: false, viewMinutes: 1 },
    });
    expect(await loadSettings()).toEqual({
      unusedTabDays: 14,
      protectedSites: [],
      groupSimilarTabs: false,
      viewMinutes: 1,
    });
  });

  it("いつも守るサイトを保存しても、日数はそのまま", async () => {
    await handleExternalMessage(
      { type: "update-settings", settings: { unusedTabDays: 3 } },
      WEB,
      db,
    );
    expect(
      await handleExternalMessage(
        { type: "update-settings", settings: { protectedSites: ["mail.google.com"] } },
        WEB,
        db,
      ),
    ).toEqual({
      ok: true,
      settings: {
        unusedTabDays: 3,
        protectedSites: ["mail.google.com"],
        groupSimilarTabs: false,
        viewMinutes: 1,
      },
    });
  });

  it("グループにまとめる設定を保存できる", async () => {
    expect(
      await handleExternalMessage(
        { type: "update-settings", settings: { groupSimilarTabs: true, viewMinutes: 1 } },
        WEB,
        db,
      ),
    ).toEqual({
      ok: true,
      settings: { unusedTabDays: 7, protectedSites: [], groupSimilarTabs: true, viewMinutes: 1 },
    });
  });

  it.each([
    ["別のサイト", { origin: "https://evil.example", url: "https://evil.example/" }],
    ["origin も url も無い", {}],
    ["ポートが違う", { url: "http://localhost:3000/" }],
    // 開発用の Web は、開発ビルドでしか受け付けない
    ["開発用のWeb", { origin: "http://localhost:5173", url: "http://localhost:5173/" }],
  ])("許可していない送信元（%s）には応答しない", (_, sender) => {
    expect(
      handleExternalMessage({ type: "get-preset-suggestions", existingPresets: [] }, sender, db),
    ).toBeUndefined();
  });

  it("origin が無くても url から判定する", async () => {
    const response = await handleExternalMessage(
      { type: "get-preset-suggestions", existingPresets: [] },
      { url: "https://chrome-tab-psi.vercel.app/" },
      db,
    );
    expect(response).toMatchObject({ ok: true });
  });

  describe("タブの整理", () => {
    const FROM_TAB = { ...WEB, tab: { id: 1, windowId: 10 } };
    const tabsApi = () =>
      ({
        tabs: {
          query: vi.fn(async () => [
            { id: 1, index: 0, windowId: 10, url: WEB.url, title: "設定", pinned: false },
            {
              id: 2,
              index: 1,
              windowId: 10,
              url: "https://a.example/",
              title: "A",
              pinned: false,
              groupId: -1,
              lastAccessed: 5,
            },
          ]),
          remove: vi.fn(async () => undefined),
          update: vi.fn(async () => {
            throw new Error("boom");
          }),
        },
      }) as unknown as OrganizeTabsApi;

    it("開いているタブと、見ていないタブとみなす日数・守るサイトを返す", async () => {
      expect(
        await handleExternalMessage({ type: "get-open-tabs" }, FROM_TAB, db, tabsApi()),
      ).toEqual({
        ok: true,
        tabs: [{ id: 2, title: "A", url: "https://a.example/", lastAccessed: 5, pinned: false }],
        unusedTabDays: 7,
        protectedSites: [],
      });
    });

    it("閉じたタブの情報を返す", async () => {
      expect(
        await handleExternalMessage(
          { type: "close-tabs", tabs: [{ id: 2, url: "https://a.example/" }] },
          FROM_TAB,
          db,
          tabsApi(),
        ),
      ).toEqual({
        ok: true,
        closed: [{ url: "https://a.example/", windowId: 10, index: 1, groupId: -1 }],
        skipped: 0,
      });
    });

    it("URLの無い古い形の close-tabs は受け付けない", async () => {
      expect(
        await handleExternalMessage({ type: "close-tabs", tabIds: [2] }, FROM_TAB, db, tabsApi()),
      ).toEqual(expect.objectContaining({ ok: false }));
    });

    it("設定ページのタブが分からないときはエラーを返す", async () => {
      expect(await handleExternalMessage({ type: "get-open-tabs" }, WEB, db, tabsApi())).toEqual({
        ok: false,
        error: "設定ページのタブが分かりませんでした",
      });
    });

    it("操作に失敗したら、種類ごとのメッセージでエラーを返す", async () => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      expect(
        await handleExternalMessage({ type: "activate-tab", tabId: 2 }, FROM_TAB, db, tabsApi()),
      ).toEqual({ ok: false, error: "タブを開けませんでした" });
    });
  });

  it("形式が不正なメッセージにはエラーを返す", async () => {
    expect(await handleExternalMessage({ type: "unknown" }, WEB, db)).toEqual({
      ok: false,
      error: "リクエストの形式が不正です",
    });
    expect(
      await handleExternalMessage({ type: "get-preset-suggestions", limit: 100 }, WEB, db),
    ).toMatchObject({ ok: false });
  });
});
