import { describe, expect, it } from "vitest";
import {
  MAX_SEARCH_RESULTS,
  normalizeForSearch,
  type SearchableTab,
  searchTabs,
  splitQuery,
} from "../utils/tab-search";

let nextId = 1;
function tab(title: string, url: string, extra: Partial<SearchableTab> = {}): SearchableTab {
  return { id: nextId++, windowId: 1, title, url, lastAccessed: 0, ...extra };
}

const SLIDE = tab(
  "課題_発表_dsプログラミング - Google スライド",
  "https://docs.google.com/presentation/d/1abc/edit",
  { lastAccessed: 300 },
);
const SHEET = tab(
  "出席管理 - Google スプレッドシート",
  "https://docs.google.com/spreadsheets/d/2def/edit",
  {
    lastAccessed: 200,
  },
);
const DOC = tab("レポート課題", "https://docs.google.com/document/d/3ghi/edit", {
  lastAccessed: 100,
});
const VIDEO = tab("講義の録画", "https://www.youtube.com/watch?v=xyz", { groupId: 7, windowId: 2 });
const TABS = [DOC, SLIDE, SHEET, VIDEO];
const GROUPS = [{ id: 7, title: "ゼミ" }];

const ids = (query: string) => searchTabs(TABS, GROUPS, query).map((result) => result.id);

describe("normalizeForSearch", () => {
  it("全角・半角、大文字・小文字、空白、ひらがな・カタカナの違いをなくす", () => {
    expect(normalizeForSearch("Google スライド")).toBe("googleスライド");
    expect(normalizeForSearch("ＧＯＯＧＬＥｽﾗｲﾄﾞ")).toBe("googleスライド");
    expect(normalizeForSearch("ぐーぐる すらいど")).toBe("グーグルスライド");
  });
});

describe("splitQuery", () => {
  it("半角・全角の空白で言葉に分ける", () => {
    expect(splitQuery(" google　スライド  発表 ")).toEqual(["google", "スライド", "発表"]);
    expect(splitQuery("   ")).toEqual([]);
  });
});

describe("searchTabs", () => {
  it("言葉を全部含むタブだけを出す（「googleスライド 発表」）", () => {
    expect(ids("googleスライド 発表")).toEqual([SLIDE.id]);
    expect(ids("google 発表")).toEqual([SLIDE.id]);
    expect(ids("スライド 出席")).toEqual([]);
  });

  it("表記のゆれがあっても見つかる", () => {
    expect(ids("ＤＳ ぷろぐらみんぐ")).toEqual([SLIDE.id]);
    expect(ids("Google スライド")).toEqual([SLIDE.id]);
  });

  it("URLで探せる", () => {
    expect(ids("docs.google.com/document")).toEqual([DOC.id]);
  });

  it("タイトルに名前が無くても、サービス名で見つかる", () => {
    // DOC のタイトルには「ドキュメント」が無い
    expect(ids("ドキュメント")).toEqual([DOC.id]);
    expect(ids("googleドキュメント")).toEqual([DOC.id]);
    expect(ids("スプシ")).toEqual([SHEET.id]);
    expect(ids("ゆーちゅーぶ")).toEqual([VIDEO.id]);
    // YouTube は Google のサービスとして扱わない（「google」で出さない）
    expect(ids("google")).not.toContain(VIDEO.id);
  });

  it("タブグループの名前で探せ、結果にグループの名前を付ける", () => {
    expect(searchTabs(TABS, GROUPS, "ゼミ")).toEqual([
      expect.objectContaining({ id: VIDEO.id, windowId: 2, groupTitle: "ゼミ" }),
    ]);
  });

  it("最近見たタブから並べる", () => {
    expect(ids("docs.google.com")).toEqual([SLIDE.id, SHEET.id, DOC.id]);
  });

  it("空の検索・IDやURLの無いタブは出さない", () => {
    expect(ids(" ")).toEqual([]);
    expect(searchTabs([{ windowId: 1, title: "x", url: "https://x.example" }], [], "x")).toEqual(
      [],
    );
    expect(searchTabs([{ id: 99, windowId: 1, title: "x" }], [], "x")).toEqual([]);
  });

  it("結果は多くても決まった数まで", () => {
    const many = Array.from({ length: 80 }, (_, i) => tab(`ページ${i}`, `https://a.example/${i}`));
    expect(searchTabs(many, [], "ページ")).toHaveLength(MAX_SEARCH_RESULTS);
  });
});
