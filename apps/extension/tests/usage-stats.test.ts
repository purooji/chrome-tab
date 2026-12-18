import { describe, expect, it } from "vitest";
import {
  buildChains,
  computeDashboard,
  heatmap,
  peakConcurrency,
  periodOf,
  type StatsEvent,
  siteKeyOf,
  topSites,
  weekdayOccurrences,
  weekdayOf,
} from "../utils/usage-stats";

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** 2026年12月の日時（パソコンの時刻）。12/16 は水曜日 */
const at = (day: number, hour = 0, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const NOW = at(18, 20);

let nextTab = 1;
function ev(partial: Partial<StatsEvent> & { url: string; openedAt: number }): StatsEvent {
  return {
    tabId: nextTab++,
    closedAt: partial.openedAt + 5 * MIN,
    lastActivatedAt: partial.openedAt,
    source: "opened",
    openedBy: "tab",
    ...partial,
  };
}

const CLASSROOM = "https://classroom.google.com/c/abc";
const SLIDES = "https://docs.google.com/presentation/d/x";
const DOCS = "https://docs.google.com/document/d/y";
const GITHUB = "https://github.com/purooji/chrome-tab";

describe("siteKeyOf", () => {
  it("Googleのサービスは名前で分け、ほかはドメインでまとめる", () => {
    expect(siteKeyOf(SLIDES)?.label).toBe("Google スライド");
    expect(siteKeyOf(DOCS)?.label).toBe("Google ドキュメント");
    expect(siteKeyOf(GITHUB)).toEqual({
      key: "github.com",
      label: "github.com",
      domain: "github.com",
    });
    expect(siteKeyOf("chrome://newtab")).toBeNull();
  });
});

describe("periodOf", () => {
  it("今日を含む直近の日数と、その前の同じ日数", () => {
    const { current, previous } = periodOf(NOW, 7);
    expect(current.start).toBe(at(12));
    expect(previous.start).toBe(at(5));
    expect(previous.end).toBe(at(12));
  });
});

describe("buildChains", () => {
  it("同じタブでのページ移動は1つのタブにまとめる", () => {
    const first = ev({
      tabId: 1,
      url: GITHUB,
      openedAt: at(16, 9),
      closedAt: at(16, 9, 10),
      lastActivatedAt: null,
    });
    const moved = ev({
      tabId: 1,
      url: DOCS,
      openedAt: at(16, 9, 10),
      closedAt: at(16, 10),
      openedBy: "navigation",
      lastActivatedAt: at(16, 9, 30),
    });
    const other = ev({ tabId: 2, url: SLIDES, openedAt: at(16, 9) });
    const chains = buildChains([moved, other, first]);
    expect(chains).toHaveLength(2);
    expect(chains[0]).toMatchObject({ start: at(16, 9), end: at(16, 10), viewed: true });
  });
});

describe("peakConcurrency", () => {
  it("開いていた期間の重なりのいちばん多いときを求める", () => {
    const chains = buildChains([
      ev({ url: GITHUB, openedAt: at(16, 9), closedAt: at(16, 12) }),
      ev({ url: DOCS, openedAt: at(16, 10), closedAt: at(16, 11) }),
      ev({ url: SLIDES, openedAt: at(16, 10, 30), closedAt: null }),
      ev({ url: CLASSROOM, openedAt: at(16, 11), closedAt: at(16, 11, 30) }),
    ]);
    const { current } = periodOf(NOW, 7);
    const result = peakConcurrency(chains, current, NOW);
    // 11時に DOCS が閉じ、同じ時刻に CLASSROOM が開くので、4つにはならない
    expect(result.peak).toBe(3);
    expect(result.at).toBe(at(16, 10, 30));
    // 12/16 は3、開いたままの SLIDES は次の日以降も1
    expect(result.daily[4]).toBe(3);
    expect(result.daily[5]).toBe(1);
  });
});

describe("topSites", () => {
  it("曜日と時間帯で絞り込める", () => {
    const visits = [
      ev({ url: CLASSROOM, openedAt: at(16, 9) }),
      ev({ url: CLASSROOM, openedAt: at(16, 10) }),
      ev({ url: GITHUB, openedAt: at(16, 13) }),
      ev({ url: GITHUB, openedAt: at(17, 9) }),
    ];
    expect(weekdayOf(at(16))).toBe(2);
    expect(topSites(visits).map((site) => [site.label, site.count])).toEqual([
      ["github.com", 2],
      ["Google Classroom", 2],
    ]);
    expect(topSites(visits, { weekday: 2, slot: 3 }).map((site) => site.label)).toEqual([
      "Google Classroom",
    ]);
  });
});

describe("heatmap", () => {
  it("曜日の回数で割り、1週あたりの平均にする", () => {
    const { current } = periodOf(NOW, 30);
    const occurrences = weekdayOccurrences(current, at(1));
    // 30日（11/19〜12/18）のうち、記録を始めた 12/1 からの18日だけを数える
    expect(occurrences.reduce((sum, n) => sum + n, 0)).toBe(18);
    const grid = heatmap(
      [ev({ url: GITHUB, openedAt: at(16, 9) }), ev({ url: GITHUB, openedAt: at(9, 9) })],
      occurrences,
    );
    expect(grid[2]?.[9]).toBeCloseTo(2 / (occurrences[2] ?? 1));
  });
});

/** 12/12〜12/18 の毎日、授業の時間に Classroom、それ以外に GitHub を開いた記録 */
function week(): StatsEvent[] {
  const events: StatsEvent[] = [];
  for (let day = 12; day <= 18; day += 1) {
    events.push(ev({ url: GITHUB, openedAt: at(day, 20) }));
    events.push(ev({ url: GITHUB, openedAt: at(day, 21) }));
    events.push(ev({ url: DOCS, openedAt: at(day, 14) }));
  }
  for (let i = 0; i < 12; i += 1) events.push(ev({ url: CLASSROOM, openedAt: at(16, 9, i * 5) }));
  return events;
}

describe("computeDashboard", () => {
  it("開いたタブは、新しいタブで開いたものだけ（ページ移動・起動時の取り込みは数えない）", () => {
    const events = [
      ev({ url: GITHUB, openedAt: at(16, 9) }),
      ev({ url: DOCS, openedAt: at(16, 9, 5), openedBy: "navigation" }),
      ev({ url: SLIDES, openedAt: at(16, 9), source: "snapshot" }),
    ];
    const stats = computeDashboard(events, NOW, 7);
    expect(stats.openedTabs.value).toBe(1);
    // サイトにはページ移動も入る
    expect(stats.visits).toHaveLength(2);
  });

  it("入れたばかりなら、記録がある日数で平均し、前の期間との差は出さない", () => {
    const events = [
      ev({ url: GITHUB, openedAt: at(17, 9) }),
      ev({ url: GITHUB, openedAt: at(18, 9) }),
    ];
    const stats = computeDashboard(events, NOW, 7);
    expect(stats.recordedDays).toBe(2);
    expect(stats.dailyAverage.value).toBe(1);
    expect(stats.hasPrevious).toBe(false);
    expect(stats.openedTabs.previous).toBeNull();
    expect(stats.tooFewForInsights).toBe(true);
    expect(stats.insights).toEqual([]);
  });

  it("開きっぱなしの時間と、見ずに閉じたタブを数える", () => {
    const events = [
      ev({
        url: GITHUB,
        openedAt: at(16, 9),
        closedAt: at(16, 9, 0) + 30 * 1000,
        lastActivatedAt: null,
      }),
      ev({ url: DOCS, openedAt: at(15, 9), closedAt: at(16, 10) }),
      ev({ url: SLIDES, openedAt: at(16, 9), closedAt: null }),
    ];
    const stats = computeDashboard(events, NOW, 7);
    expect(stats.durations.find((bucket) => bucket.label === "1分未満")?.count).toBe(1);
    expect(stats.durations.find((bucket) => bucket.label === "1日以上")?.count).toBe(1);
    expect(stats.stillOpen).toBe(1);
    expect(stats.unviewed).toMatchObject({ closed: 2, unviewed: 1, rate: 0.5 });
  });

  it("まとめは、いちばんよく開く曜日・時間帯のサイトから出す", () => {
    const stats = computeDashboard(week(), NOW, 7);
    expect(stats.tooFewForInsights).toBe(false);
    const text = stats.insights.map((insight) => insight.parts.map((part) => part.text).join(""));
    expect(text[0]).toBe("水曜 9〜12時に、Google Classroom をいちばんよく開いています");
    expect(stats.insights.length).toBeLessThanOrEqual(3);
  });

  it("前の期間の記録がそろっていれば、増えた割合を出す", () => {
    const before = [];
    for (let day = 5; day <= 11; day += 1) before.push(ev({ url: GITHUB, openedAt: at(day, 20) }));
    before.push(ev({ url: GITHUB, openedAt: at(4, 20) }));
    const stats = computeDashboard([...before, ...week()], NOW, 7);
    expect(stats.hasPrevious).toBe(true);
    expect(stats.openedTabs.previous).toBe(7);
    const ids = stats.insights.map((insight) => insight.id);
    expect(ids).toContain("tab-trend");
  });
});

describe("weekdayOccurrences", () => {
  it("記録を始める前の日は数えない", () => {
    const { current } = periodOf(NOW, 7);
    expect(weekdayOccurrences(current, at(17, 12))).toEqual([0, 0, 0, 1, 1, 0, 0]);
    expect(DAY).toBe(86400000);
  });
});

describe("まとめの文", () => {
  const texts = (events: StatsEvent[], days: number) =>
    computeDashboard(events, NOW, days).insights.map((insight) =>
      insight.parts.map((part) => part.text).join(""),
    );

  it("30日では、毎週同じ曜日に開くサイトを出す", () => {
    const events: StatsEvent[] = [];
    // 記録は 11/1 から（前の期間もそろっている）
    events.push(ev({ url: GITHUB, openedAt: new Date(2026, 10, 1, 12).getTime() }));
    for (const day of [23, 30])
      events.push(ev({ url: SLIDES, openedAt: new Date(2026, 10, day, 10).getTime() }));
    for (const day of [7, 14]) events.push(ev({ url: SLIDES, openedAt: at(day, 10) }));
    for (let i = 0; i < 40; i += 1)
      events.push(ev({ url: GITHUB, openedAt: at(1 + (i % 17), 21) }));
    const result = texts(events, 30);
    expect(result).toContain("毎週月曜に Google スライド を開いています");
  });

  it("1日以上開きっぱなしのタブと、同じページを同時に開いていた回数", () => {
    const events = week();
    events.push(ev({ url: DOCS, openedAt: at(14, 9), closedAt: null }));
    for (let i = 0; i < 3; i += 1) {
      events.push(ev({ url: GITHUB, openedAt: at(17, 8), closedAt: at(17, 12) }));
    }
    const ids = computeDashboard(events, NOW, 7).insights.map((insight) => insight.id);
    expect(ids).toEqual(["busiest-slot", "long-open", "duplicates"]);
  });
});
