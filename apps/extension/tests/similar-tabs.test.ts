import { describe, expect, it, vi } from "vitest";
import {
  clusterSimilarTabs,
  needsSimilarTabSort,
  planSimilarTabSort,
  retryWhileDragging,
  type SimilarTabsApi,
  type SortableTab,
  sortSimilarTabs,
  TAB_GROUP_ID_NONE,
} from "../utils/similar-tabs";

const NONE = TAB_GROUP_ID_NONE;

type FakeTab = { id: number; url: string; groupId: number; pinned: boolean };

/** タブを [id, URL, groupId?, pinned?] の配列から作る */
function strip(...rows: [number, string, number?, boolean?][]): FakeTab[] {
  return rows.map(([id, url, groupId = NONE, pinned = false]) => ({ id, url, groupId, pinned }));
}

function withIndex(tabs: FakeTab[]): SortableTab[] {
  return tabs.map((tab, index) => ({ ...tab, index }));
}

/**
 * Chromeのタブ列をまねた模擬API。move は1枚ずつ index, index+1, ... に置き、
 * 置いた先の両隣が同じグループならそのグループに入り、自分のグループの外に出たら外れる。
 */
function fakeApi(initial: FakeTab[], options: { failTimes?: number } = {}) {
  const tabs = initial.map((tab) => ({ ...tab }));
  let failures = options.failTimes ?? 0;
  const api = {
    tabs: {
      query: vi.fn(async () => withIndex(tabs)),
      move: vi.fn(async (ids: number | number[], { index }: { index: number }) => {
        if (failures > 0) {
          failures--;
          throw new Error("Tabs cannot be edited right now (user may be dragging a tab).");
        }
        for (const [k, id] of [ids].flat().entries()) {
          const from = tabs.findIndex((tab) => tab.id === id);
          const [tab] = tabs.splice(from, 1);
          if (!tab) throw new Error(`no tab ${id}`);
          tabs.splice(index + k, 0, tab);
          const left = tabs[index + k - 1];
          const right = tabs[index + k + 1];
          if (left && right && left.groupId !== NONE && left.groupId === right.groupId) {
            tab.groupId = left.groupId;
          } else if (left?.groupId !== tab.groupId && right?.groupId !== tab.groupId) {
            tab.groupId = NONE;
          }
        }
        return [];
      }),
      group: vi.fn(async ({ groupId, tabIds }: { groupId: number; tabIds: number[] }) => {
        for (const tab of tabs) if (tabIds.includes(tab.id)) tab.groupId = groupId;
        return groupId;
      }),
      ungroup: vi.fn(async (tabIds: number[]) => {
        for (const tab of tabs) if (tabIds.includes(tab.id)) tab.groupId = NONE;
      }),
    },
  };
  return {
    api: api as unknown as SimilarTabsApi,
    mock: api,
    order: () => tabs.map((tab) => tab.id),
    groups: () => Object.fromEntries(tabs.map((tab) => [tab.id, tab.groupId])),
  };
}

const noWait = async () => {};

const GH = "https://github.com/purooji/chrome-tab";
const GH2 = "https://github.com/purooji/other/pulls";
const NOTION = "https://www.notion.so/team/page";
const DOCS = "https://docs.google.com/document/d/1";

describe("clusterSimilarTabs", () => {
  it("同じ groupKey のタブを、最初に出てきた順に隣り合わせる（塊の中は元の順）", () => {
    const tabs = withIndex(
      strip([1, GH], [2, NOTION], [3, GH2], [4, DOCS], [5, "https://www.notion.so/team/other"]),
    );
    expect(clusterSimilarTabs(tabs).map((tab) => tab.id)).toEqual([1, 3, 2, 5, 4]);
  });

  it("chrome:// やURLの無いタブも扱える", () => {
    const tabs = withIndex(
      strip([1, "chrome://newtab/"], [2, GH], [3, ""], [4, "chrome://newtab/"]),
    );
    expect(clusterSimilarTabs(tabs).map((tab) => tab.id)).toEqual([1, 4, 2, 3]);
  });
});

describe("planSimilarTabSort", () => {
  it("すでに並んでいれば何もしない", () => {
    const plan = planSimilarTabSort(withIndex(strip([1, GH], [2, GH2], [3, NOTION])));
    expect(plan).toEqual({ ungrouped: null, groups: [], movedCount: 0 });
  });

  it("ピン留めタブは動かさない", () => {
    const plan = planSimilarTabSort(
      withIndex(strip([1, NOTION, NONE, true], [2, GH], [3, NOTION], [4, GH2])),
    );
    expect(plan.ungrouped).toEqual({ ids: [2, 4, 3], index: 1 });
    expect(plan.movedCount).toBe(2);
  });
});

describe("needsSimilarTabSort", () => {
  it("似たタブが離れていれば並べ替えが必要", () => {
    expect(needsSimilarTabSort(withIndex(strip([1, GH], [2, NOTION], [3, GH2])))).toBe(true);
  });

  it("並んでいる・タブが1枚・ピン留めだけなら不要", () => {
    expect(needsSimilarTabSort(withIndex(strip([1, GH], [2, GH2], [3, NOTION])))).toBe(false);
    expect(needsSimilarTabSort(withIndex(strip([1, GH])))).toBe(false);
    expect(
      needsSimilarTabSort(withIndex(strip([1, GH, NONE, true], [2, NOTION, NONE, true]))),
    ).toBe(false);
  });
});

describe("sortSimilarTabs", () => {
  it("似たタブを隣り合わせに並べ替える", async () => {
    const fake = fakeApi(strip([1, GH], [2, NOTION], [3, GH2], [4, DOCS], [5, NOTION]));
    const result = await sortSimilarTabs(fake.api, 1, noWait);
    expect(fake.order()).toEqual([1, 3, 2, 5, 4]);
    // 位置が変わったのは 3・2・5・4 の4枚
    expect(result.movedCount).toBe(4);
  });

  it("並んでいればタブを動かさない", async () => {
    const fake = fakeApi(strip([1, GH], [2, GH2], [3, NOTION]));
    expect(await sortSimilarTabs(fake.api, 1, noWait)).toEqual({ movedCount: 0 });
    expect(fake.mock.tabs.move).not.toHaveBeenCalled();
  });

  it("ピン留めタブはそのまま左端に残す", async () => {
    const fake = fakeApi(strip([1, NOTION, NONE, true], [2, GH], [3, NOTION], [4, GH2]));
    await sortSimilarTabs(fake.api, 1, noWait);
    expect(fake.order()).toEqual([1, 2, 4, 3]);
  });

  it("タブグループの所属を変えずに、グループの中とグループ外をそれぞれ並べ替える", async () => {
    const fake = fakeApi(
      strip(
        [1, GH],
        [2, NOTION],
        // グループ10：GitHub と Docs が混ざっている
        [3, DOCS, 10],
        [4, GH, 10],
        [5, DOCS, 10],
        [6, GH2],
        [7, NOTION],
      ),
    );
    const before = fake.groups();

    await sortSimilarTabs(fake.api, 1, noWait);

    // グループ外はまとめて最初の位置に、グループの中は中だけで並べる
    expect(fake.order()).toEqual([1, 6, 2, 7, 3, 5, 4]);
    expect(fake.groups()).toEqual(before);
  });

  it("グループの中に入ってしまったタブは、グループ外に戻す", async () => {
    const fake = fakeApi(strip([1, GH], [2, DOCS, 10], [3, DOCS, 10], [4, GH2]));
    // move を「グループの中に置く」ように細工する
    fake.mock.tabs.move.mockImplementationOnce(async () => {
      await fake.mock.tabs.group({ groupId: 10, tabIds: [4] });
      return [];
    });
    await sortSimilarTabs(fake.api, 1, noWait);
    expect(fake.mock.tabs.ungroup).toHaveBeenCalledWith([4]);
    expect(fake.groups()[4]).toBe(NONE);
  });

  it("タブのドラッグ中で編集できないときは、待って再試行する", async () => {
    const fake = fakeApi(strip([1, GH], [2, NOTION], [3, GH2]), { failTimes: 2 });
    const wait = vi.fn(async () => {});
    await sortSimilarTabs(fake.api, 1, wait);
    expect(fake.order()).toEqual([1, 3, 2]);
    expect(wait).toHaveBeenCalledTimes(2);
  });
});

describe("retryWhileDragging", () => {
  it("ドラッグ中以外のエラーはすぐに投げる", async () => {
    const action = vi.fn(async () => {
      throw new Error("No tab with id: 1");
    });
    await expect(retryWhileDragging(action, noWait)).rejects.toThrow("No tab");
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("再試行は5回まで", async () => {
    const action = vi.fn(async () => {
      throw new Error("Tabs cannot be edited right now (user may be dragging a tab).");
    });
    await expect(retryWhileDragging(action, noWait)).rejects.toThrow("cannot be edited");
    expect(action).toHaveBeenCalledTimes(5);
  });
});
