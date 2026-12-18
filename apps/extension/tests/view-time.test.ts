import { describe, expect, it } from "vitest";
import {
  applyViewTimes,
  EMPTY_VIEW_TIMES,
  forgetTab,
  lastViewedAt,
  parseViewTimes,
  rememberTabs,
  replaceTab,
  switchVisibleTab,
  type ViewTimes,
  viewMinutesToMs,
} from "../utils/view-time";

const MIN = 60_000;
const ONE_MINUTE = viewMinutesToMs(1);

describe("switchVisibleTab", () => {
  it("決めた時間以上出ていたタブだけを「見た」にする", () => {
    let state: ViewTimes = switchVisibleTab(EMPTY_VIEW_TIMES, 1, 0, ONE_MINUTE);
    // 1を2分表示してから2へ
    state = switchVisibleTab(state, 2, 2 * MIN, ONE_MINUTE);
    expect(state.seen).toEqual({ 1: 2 * MIN });
    // 2は10秒で通り過ぎて3へ（2は「見た」にならない）
    state = switchVisibleTab(state, 3, 2 * MIN + 10_000, ONE_MINUTE);
    expect(state.seen).toEqual({ 1: 2 * MIN });
    expect(state.current).toEqual({ tabId: 3, since: 2 * MIN + 10_000 });
  });

  it("Chromeが前に無くなったら測るのをやめ、それまでの時間で判定する", () => {
    const state = switchVisibleTab(
      switchVisibleTab(EMPTY_VIEW_TIMES, 1, 0, ONE_MINUTE),
      null,
      30_000,
      ONE_MINUTE,
    );
    expect(state).toEqual({ seen: {}, current: null });
  });

  it("同じタブのままなら、出し始めた時刻は変えない", () => {
    const start = switchVisibleTab(EMPTY_VIEW_TIMES, 1, 0, ONE_MINUTE);
    expect(switchVisibleTab(start, 1, 30_000, ONE_MINUTE).current).toEqual({ tabId: 1, since: 0 });
  });
});

describe("lastViewedAt", () => {
  const state: ViewTimes = { seen: { 1: 5 * MIN }, current: { tabId: 2, since: 10 * MIN } };

  it("記録があれば記録の時刻、無ければ Chromeの lastAccessed", () => {
    expect(lastViewedAt({ id: 1, lastAccessed: 9 * MIN }, state, 20 * MIN, ONE_MINUTE)).toBe(
      5 * MIN,
    );
    expect(lastViewedAt({ id: 3, lastAccessed: 7 * MIN }, state, 20 * MIN, ONE_MINUTE)).toBe(
      7 * MIN,
    );
  });

  it("いま決めた時間以上出ているタブは、今「見た」", () => {
    expect(lastViewedAt({ id: 2, lastAccessed: 10 * MIN }, state, 20 * MIN, ONE_MINUTE)).toBe(
      20 * MIN,
    );
  });

  it("「すぐ」（0分）なら、今までどおり Chromeの lastAccessed", () => {
    expect(lastViewedAt({ id: 1, lastAccessed: 9 * MIN }, state, 20 * MIN, 0)).toBe(9 * MIN);
  });
});

describe("rememberTabs・forgetTab・replaceTab", () => {
  it("記録の無いタブだけに、はじめの時刻を入れる", () => {
    const state = rememberTabs(
      { seen: { 1: 100 }, current: null },
      [{ id: 1, lastAccessed: 999 }, { id: 2, lastAccessed: 50 }, { id: 3 }],
      700,
    );
    expect(state.seen).toEqual({ 1: 100, 2: 50, 3: 700 });
  });

  it("閉じたタブの記録を消し、IDが入れ替わったら記録を移す", () => {
    const state: ViewTimes = { seen: { 1: 100, 2: 200 }, current: { tabId: 2, since: 5 } };
    expect(forgetTab(state, 2)).toEqual({ seen: { 1: 100 }, current: null });
    expect(replaceTab(state, 9, 2)).toEqual({
      seen: { 1: 100, 9: 200 },
      current: { tabId: 9, since: 5 },
    });
  });
});

describe("applyViewTimes", () => {
  it("タブの lastAccessed を「最後に見た時刻」に置き換える", () => {
    const tabs = [
      { id: 1, url: "https://a.example/", lastAccessed: 9 },
      { id: 2, url: "https://b.example/", lastAccessed: 8 },
    ];
    expect(applyViewTimes(tabs, { seen: { 1: 3 }, current: null }, 100, ONE_MINUTE)).toEqual([
      { id: 1, url: "https://a.example/", lastAccessed: 3 },
      { id: 2, url: "https://b.example/", lastAccessed: 8 },
    ]);
  });
});

describe("parseViewTimes", () => {
  it("壊れている値は空にする", () => {
    expect(parseViewTimes(undefined)).toEqual(EMPTY_VIEW_TIMES);
    expect(parseViewTimes({ seen: { 1: "x", 2: 5 }, current: { tabId: "1" } })).toEqual({
      seen: { 2: 5 },
      current: null,
    });
  });
});
