import { describe, expect, it } from "vitest";
import {
  DEFAULT_UNUSED_TAB_DAYS,
  findUnusedTabs,
  formatSinceLastAccess,
} from "../utils/unused-tabs";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 17);
const daysAgo = (days: number) => NOW - days * DAY;

const tab = (id: number, lastAccessed: number | undefined, extra = {}) => ({
  id,
  url: `https://example.com/${id}`,
  title: `タブ${id}`,
  active: false,
  pinned: false,
  lastAccessed,
  ...extra,
});

const ids = (tabs: readonly { id: number }[]) => tabs.map(({ id }) => id);

describe("findUnusedTabs", () => {
  it("デフォルトは7日", () => {
    expect(DEFAULT_UNUSED_TAB_DAYS).toBe(7);
  });

  it("最後に表示してから7日以上たったタブだけを、古い順に返す", () => {
    const result = findUnusedTabs(
      [tab(1, daysAgo(8)), tab(2, daysAgo(6)), tab(3, daysAgo(30)), tab(4, daysAgo(7))],
      NOW,
    );
    // ちょうど7日のタブも含める
    expect(ids(result)).toEqual([3, 1, 4]);
    expect(result[0]).toEqual({
      id: 3,
      url: "https://example.com/3",
      title: "タブ3",
      lastAccessed: daysAgo(30),
    });
  });

  it("日数は変えられる", () => {
    const tabs = [tab(1, daysAgo(2)), tab(2, daysAgo(1))];
    expect(ids(findUnusedTabs(tabs, NOW, 2))).toEqual([1]);
    expect(ids(findUnusedTabs(tabs, NOW, 30))).toEqual([]);
  });

  it("表示中・ピン留め・音が出ているタブは閉じる候補にしない", () => {
    const old = daysAgo(10);
    const result = findUnusedTabs(
      [
        tab(1, old, { active: true }),
        tab(2, old, { pinned: true }),
        tab(3, old, { audible: true }),
        tab(4, old),
      ],
      NOW,
    );
    expect(ids(result)).toEqual([4]);
  });

  it("読み込み中・URLやIDが無い・最後に表示した時刻が分からないタブは含めない", () => {
    const old = daysAgo(10);
    const result = findUnusedTabs(
      [
        tab(1, old, { pendingUrl: "https://example.com/next" }),
        tab(2, old, { url: undefined }),
        tab(3, old, { id: undefined }),
        tab(4, undefined),
        tab(5, old),
      ],
      NOW,
    );
    expect(ids(result)).toEqual([5]);
  });

  it("タイトルが無ければURLを使う", () => {
    const [result] = findUnusedTabs([tab(1, daysAgo(10), { title: "" })], NOW);
    expect(result?.title).toBe("https://example.com/1");
  });
});

describe("formatSinceLastAccess", () => {
  const MINUTE = 60 * 1000;
  it.each([
    [30 * 1000, "たった今"],
    [MINUTE, "1分前"],
    [59 * MINUTE, "59分前"],
    [60 * MINUTE, "1時間前"],
    [23 * 60 * MINUTE + 59 * MINUTE, "23時間前"],
    [DAY, "1日前"],
    [12 * DAY + 5 * 60 * MINUTE, "12日前"],
  ])("%i ms 前は「%s」", (elapsed, expected) => {
    expect(formatSinceLastAccess(NOW - elapsed, NOW)).toBe(expected);
  });

  it("時計のずれで未来の時刻になっていても、マイナスにしない", () => {
    expect(formatSinceLastAccess(NOW + 5 * MINUTE, NOW)).toBe("たった今");
  });
});
