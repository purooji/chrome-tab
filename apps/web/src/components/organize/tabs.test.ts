import { describe, expect, it } from "vitest";
import {
  countTabs,
  duplicateCloseCandidates,
  filterTabs,
  findDuplicateGroups,
  findUnusedTabs,
  formatLastViewed,
  groupBySite,
  isProtected,
  protectableSiteOf,
  toSiteHost,
} from "./tabs";
import type { OpenTab } from "./types";

const DAY = 24 * 60 * 60 * 1000;
// 2026-12-17 15:00（ローカル時刻）
const now = new Date(2026, 11, 17, 15, 0).getTime();

function tab(id: string, url: string, ago: number, title = id): OpenTab {
  return { id, title, url, lastViewedAt: now - ago };
}

describe("findDuplicateGroups", () => {
  it("同じページを最近見た順にまとめ、1つしかないページは入れない", () => {
    const groups = findDuplicateGroups([
      tab("a1", "https://docs.google.com/d/1", 3 * DAY),
      tab("b", "https://github.com/", 0),
      tab("a2", "https://docs.google.com/d/1/", 1000),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.tabs.map((t) => t.id)).toEqual(["a2", "a1"]);
  });

  it("閉じる候補は、いちばん最近見たタブ以外", () => {
    const groups = findDuplicateGroups([
      tab("x1", "https://a.com/x", 10),
      tab("x2", "https://a.com/x", 5),
      tab("x3", "https://a.com/x", 20),
    ]);
    expect(duplicateCloseCandidates(groups).map((t) => t.id)).toEqual(["x1", "x3"]);
  });
});

describe("findUnusedTabs", () => {
  it("7日以上見ていないタブを、見ていない期間の長い順に返す", () => {
    const result = findUnusedTabs(
      [
        tab("six", "https://a.com/1", 6.9 * DAY),
        tab("seven", "https://a.com/2", 7 * DAY),
        tab("eleven", "https://a.com/3", 11 * DAY),
      ],
      now,
    );
    expect(result.map((t) => t.id)).toEqual(["eleven", "seven"]);
  });

  it("日数は一般設定の値を使える", () => {
    const tabs = [tab("two", "https://a.com/1", 2 * DAY), tab("three", "https://a.com/2", 3 * DAY)];
    expect(findUnusedTabs(tabs, now, 3).map((t) => t.id)).toEqual(["three"]);
    expect(countTabs(tabs, now, 3).unused).toBe(1);
  });
});

describe("groupBySite", () => {
  it("タブの多いサイトから並べる", () => {
    const groups = groupBySite([
      tab("m", "https://mail.google.com/", 0),
      tab("d1", "https://docs.google.com/1", 10),
      tab("d2", "https://docs.google.com/2", 5),
    ]);
    expect(groups.map((g) => g.host)).toEqual(["docs.google.com", "mail.google.com"]);
    expect(groups[0]?.tabs.map((t) => t.id)).toEqual(["d2", "d1"]);
  });
});

describe("isProtected", () => {
  const t = tab("m", "https://mail.google.com/mail/u/0", 0);
  it("いつも守るサイトのタブは守られる（同じドメインのときだけ）", () => {
    expect(isProtected(t, { sites: ["mail.google.com"] })).toBe(true);
    expect(isProtected(t, { sites: ["google.com"] })).toBe(false);
    expect(isProtected(t, { sites: [] })).toBe(false);
  });

  it("件数には、守っているタブを数えない", () => {
    const tabs = [
      tab("m1", "https://mail.google.com/", 0),
      tab("m2", "https://mail.google.com/", 1000),
      tab("d1", "https://docs.google.com/", 0),
      tab("d2", "https://docs.google.com/", 1000),
    ];
    expect(countTabs(tabs, now).duplicates).toBe(2);
    expect(countTabs(tabs, now, 7, { sites: ["mail.google.com"] }).duplicates).toBe(1);
  });

  it("ピン留めのタブは守られる", () => {
    expect(isProtected({ ...t, pinned: true }, { sites: [] })).toBe(true);
  });
});

describe("filterTabs", () => {
  it("タイトルかURLで探す（大文字・小文字は区別しない）", () => {
    const tabs = [tab("a", "https://github.com/", 0, "GitHub"), tab("b", "https://x.com/", 0)];
    expect(filterTabs(tabs, "github").map((t) => t.id)).toEqual(["a"]);
    expect(filterTabs(tabs, " ").map((t) => t.id)).toEqual(["a", "b"]);
  });
});

describe("formatLastViewed", () => {
  it("今日・昨日・○日前で書く", () => {
    expect(formatLastViewed(new Date(2026, 11, 17, 10, 42).getTime(), now)).toBe("今日 10:42");
    expect(formatLastViewed(new Date(2026, 11, 16, 8, 5).getTime(), now)).toBe("昨日 8:05");
    expect(formatLastViewed(now - 8 * DAY, now)).toBe("8日前");
  });
});

describe("toSiteHost", () => {
  it("URLでもドメインでもドメインを取り出す", () => {
    expect(toSiteHost("https://www.Example.com/path")).toBe("example.com");
    expect(toSiteHost("mail.google.com")).toBe("mail.google.com");
  });
  it("ドメインとして読めないものは null", () => {
    expect(toSiteHost("")).toBeNull();
    expect(toSiteHost("メール")).toBeNull();
    expect(toSiteHost("localhost")).toBeNull();
  });
});

describe("countTabs", () => {
  it("開いている数・重複して閉じられる数・見ていない数を数える", () => {
    expect(
      countTabs(
        [
          tab("a1", "https://a.com/", 0),
          tab("a2", "https://a.com/", 10),
          tab("old", "https://b.com/", 9 * DAY),
        ],
        now,
      ),
    ).toEqual({ open: 3, duplicates: 1, unused: 1 });
  });
});

describe("protectableSiteOf", () => {
  it("http / https のページは、いつも守るサイトに入れるドメインを返す（www. は取る）", () => {
    expect(protectableSiteOf("https://mail.google.com/mail/u/0")).toBe("mail.google.com");
    expect(protectableSiteOf("http://www.example.com/a")).toBe("example.com");
  });

  it("http / https 以外や、保存できないホスト名のタブは守れない", () => {
    for (const url of [
      "chrome://newtab/",
      "chrome-extension://abc/sidepanel.html",
      "file:///Users/a/memo.txt",
      "about:blank",
      "http://localhost:5173/",
      "URLではない",
    ]) {
      expect(protectableSiteOf(url)).toBeNull();
    }
  });
});
