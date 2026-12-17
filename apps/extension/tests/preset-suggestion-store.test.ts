import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import {
  DISMISSED_SUGGESTIONS_KEY,
  dismissSuggestion,
  getDismissedSuggestionIds,
  loadPresetSuggestions,
} from "../utils/preset-suggestion-store";
import { createUsageLogDb, type TabEvent, type UsageLogDb } from "../utils/usage-log/db";

let db: UsageLogDb;
let dbCount = 0;
let clock = 0;

beforeEach(() => {
  fakeBrowser.reset();
  db = createUsageLogDb(`test-suggestion-store-${++dbCount}`);
});

afterEach(async () => {
  await db.delete();
});

/** 同じセッションで urls を一緒に開いたことを times 回記録する */
async function openTogether(times: number, prefix: string, urls: string[]) {
  const events: Omit<TabEvent, "id">[] = [];
  for (let i = 0; i < times; i++) {
    for (const url of urls) {
      const { hostname } = new URL(url);
      clock += 1000;
      events.push({
        tabId: 1,
        windowId: 1,
        url,
        domain: hostname,
        groupKey: hostname,
        title: "",
        openedAt: clock,
        closedAt: null,
        lastActivatedAt: null,
        sessionId: `${prefix}-${i}`,
        source: "opened",
        openedBy: "tab",
      });
    }
  }
  await db.tabEvents.bulkAdd(events);
}

describe("却下した候補の保存", () => {
  it("却下したIDを保存し、同じIDは重複させない", async () => {
    await dismissSuggestion("a");
    await dismissSuggestion("b");
    await dismissSuggestion("a");
    expect(await getDismissedSuggestionIds()).toEqual(["b", "a"]);
  });

  it("保存は直近200件まで", async () => {
    for (let i = 0; i < 205; i++) {
      await dismissSuggestion(`id-${i}`);
    }
    const ids = await getDismissedSuggestionIds();
    expect(ids).toHaveLength(200);
    expect(ids[0]).toBe("id-5");
  });

  it("保存された値が壊れていても空として扱う", async () => {
    await fakeBrowser.storage.local.set({ [DISMISSED_SUGGESTIONS_KEY]: "broken" });
    expect(await getDismissedSuggestionIds()).toEqual([]);
  });
});

describe("loadPresetSuggestions", () => {
  it("ログが少なければ何も返さない", async () => {
    await openTogether(2, "s", ["https://a.example", "https://b.example"]);
    expect(await loadPresetSuggestions(db, [])).toEqual([]);
  });

  it("上位3件まで返す", async () => {
    await openTogether(6, "ab", ["https://a.example", "https://b.example"]);
    await openTogether(5, "cd", ["https://c.example", "https://d.example"]);
    await openTogether(4, "ef", ["https://e.example", "https://f.example"]);
    await openTogether(3, "gh", ["https://g.example", "https://h.example"]);

    const result = await loadPresetSuggestions(db, []);
    expect(result.map((s) => s.support)).toEqual([6, 5, 4]);
  });

  it("却下した候補を除き、次の候補で埋める", async () => {
    await openTogether(6, "ab", ["https://a.example", "https://b.example"]);
    await openTogether(5, "cd", ["https://c.example", "https://d.example"]);
    await openTogether(4, "ef", ["https://e.example", "https://f.example"]);
    await openTogether(3, "gh", ["https://g.example", "https://h.example"]);

    const [first] = await loadPresetSuggestions(db, []);
    await dismissSuggestion(first?.id ?? "");

    const result = await loadPresetSuggestions(db, []);
    expect(result.map((s) => s.support)).toEqual([5, 4, 3]);
  });

  it("既存のプリセットと同じ組み合わせは出さない", async () => {
    await openTogether(3, "ab", ["https://a.example", "https://b.example"]);
    // URLの末尾やクエリが違っても groupKey が同じなら同じとみなす
    const presets = [{ urls: ["https://a.example/?ref=x", "https://b.example"] }];
    expect(await loadPresetSuggestions(db, presets)).toEqual([]);
  });
});
