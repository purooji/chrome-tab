import { describe, expect, it } from "vitest";
import { findDuplicateTabs } from "../utils/duplicate-tabs";
import {
  closableDuplicates,
  protectedTabIds,
  reloadedProtectedSites,
} from "../utils/sidepanel-tabs";

function tab(id: number, url: string, index = id) {
  return { id, url, title: `タブ${id}`, index, active: false, pinned: false };
}

const TABS = [
  tab(1, "https://example.com/"),
  tab(2, "https://example.com/"),
  tab(3, "https://mail.google.com/mail/u/0/"),
  tab(4, "https://mail.google.com/mail/u/0/"),
];

describe("closableDuplicates", () => {
  it("残すタブと、いつも守るサイトのタブは閉じる候補に入れない", () => {
    const groups = findDuplicateTabs(TABS);
    expect(closableDuplicates(groups, ["mail.google.com"]).map((t) => t.id)).toEqual([2]);
  });

  it("守るサイトが無ければ、残すタブ以外の重複がすべて候補", () => {
    const groups = findDuplicateTabs(TABS);
    expect(closableDuplicates(groups, []).map((t) => t.id)).toEqual([2, 4]);
  });
});

describe("protectedTabIds", () => {
  it("いつも守るサイトのタブのIDを返す（www. は同じサイトとみなす）", () => {
    expect(
      protectedTabIds(
        [
          ...TABS,
          { id: 5, url: "https://www.example.org/a" },
          { id: 6, url: "https://google.com/" },
        ],
        ["mail.google.com", "example.org"],
      ),
    ).toEqual(new Set([3, 4, 5]));
  });
});

describe("reloadedProtectedSites", () => {
  it("新しい設定が読めたら、新しい守るサイトを使う", () => {
    expect(reloadedProtectedSites({ protectedSites: ["mail.google.com"] }, [])).toEqual([
      "mail.google.com",
    ]);
  });

  it("読めなかったら、今の守るサイトのまま", () => {
    const current = ["example.org"];
    expect(reloadedProtectedSites(null, current)).toBe(current);
  });

  it("新しく守るサイトになったタブは、閉じる候補から外れる", () => {
    const groups = findDuplicateTabs(TABS);
    const before = reloadedProtectedSites(null, []);
    expect(closableDuplicates(groups, before).map((t) => t.id)).toEqual([2, 4]);

    const after = reloadedProtectedSites({ protectedSites: ["mail.google.com"] }, before);
    expect(closableDuplicates(groups, after).map((t) => t.id)).toEqual([2]);
    expect(protectedTabIds(TABS, after)).toEqual(new Set([3, 4]));
  });
});
