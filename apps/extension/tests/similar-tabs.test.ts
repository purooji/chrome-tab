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
    expect(planSimilarTabSort(withIndex(strip([1, GH], [2, GH2], [3, NOTION])))).toEqual({
      moves: [],
    });
  });

  it("離れている似たタブだけを、塊の最初のタブの直後に寄せる", () => {
    const plan = planSimilarTabSort(withIndex(strip([1, GH], [2, NOTION], [3, DOCS], [4, GH2])));
    expect(plan.moves).toEqual([{ tabId: 4, index: 1 }]);
  });

  it("ピン留めタブは動かさず、その分だけ位置をずらす", () => {
    const plan = planSimilarTabSort(
      withIndex(strip([1, NOTION, NONE, true], [2, GH], [3, NOTION], [4, GH2])),
    );
    expect(plan.moves).toEqual([{ tabId: 4, index: 2 }]);
  });

  it("似たタブが無ければ、グループをはさんで離れていても何もしない", () => {
    const plan = planSimilarTabSort(withIndex(strip([1, GH], [2, DOCS, 10], [3, NOTION])));
    expect(plan.moves).toEqual([]);
  });

  it("グループの内と外にある同じサイトのタブは、別の塊として扱う", () => {
    const plan = planSimilarTabSort(withIndex(strip([1, GH], [2, GH2, 10], [3, NOTION])));
    expect(plan.moves).toEqual([]);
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
    // 動かしたのは、離れていた 3（GitHub）と 5（Notion）の2枚だけ
    expect(result.movedCount).toBe(2);
  });

  it("グループの位置は変えず、グループをはさんで離れた似たタブだけを寄せる", async () => {
    const fake = fakeApi(
      strip(
        [1, GH],
        [2, NOTION],
        [3, DOCS, 10],
        [4, DOCS, 10],
        [5, "https://example.com"],
        [6, GH2],
      ),
    );
    const before = fake.groups();

    await sortSimilarTabs(fake.api, 1, noWait);

    // GitHub の2枚目だけが1枚目の隣に来て、Notion・グループ・example.com の並びは変わらない
    expect(fake.order()).toEqual([1, 6, 2, 3, 4, 5]);
    expect(fake.groups()).toEqual(before);
    expect(fake.mock.tabs.move).toHaveBeenCalledTimes(1);
  });

  it("似たタブが無ければ、グループをはさんで離れていても動かさない", async () => {
    const fake = fakeApi(strip([1, GH], [2, DOCS, 10], [3, NOTION]));
    expect(await sortSimilarTabs(fake.api, 1, noWait)).toEqual({ movedCount: 0 });
    expect(fake.mock.tabs.move).not.toHaveBeenCalled();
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

describe("ランダムな並びでの性質", () => {
  it("似たタブが隣り合い、所属・グループの並び・ピン留めは変わらず、タブは左へだけ動く", async () => {
    let seed = 1;
    const random = (n: number) => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return Math.floor((seed / 2_147_483_648) * n);
    };
    const sites = [
      "https://a.example/x",
      "https://b.example/y",
      "https://c.example/z",
      "chrome://newtab/",
    ];
    const site = () => sites[random(sites.length)] as string;
    const groupOrder = (tabs: SortableTab[]) => [
      ...new Set(tabs.filter((tab) => tab.groupId !== NONE).map((tab) => tab.groupId)),
    ];

    for (let round = 0; round < 200; round++) {
      // ピン留めのあとに、グループ外のタブとタブグループ（同じグループは連続）を混ぜて並べる
      const rows: [number, string, number?, boolean?][] = [];
      let id = 1;
      for (let i = random(3); i > 0; i--) rows.push([id++, site(), NONE, true]);
      for (let block = 2 + random(4); block > 0; block--) {
        const groupId = random(2) === 0 ? NONE : 100 + block;
        for (let i = 1 + random(4); i > 0; i--) rows.push([id++, site(), groupId]);
      }
      const before = withIndex(strip(...rows));
      const fake = fakeApi(strip(...rows));
      const groupsBefore = fake.groups();

      // 動かす直前の位置と移動先を記録しつつ、模擬APIで動かす
      const moves: { from: number; to: number }[] = [];
      const move = fake.mock.tabs.move.getMockImplementation();
      fake.mock.tabs.move.mockImplementation((async (tabId: number, options: { index: number }) => {
        moves.push({ from: fake.order().indexOf(tabId), to: options.index });
        return move?.(tabId, options);
      }) as never);

      await sortSimilarTabs(fake.api, 1, noWait);

      const byId = new Map(before.map((tab) => [tab.id, tab]));
      const after = withIndex(fake.order().map((tabId) => byId.get(tabId) as FakeTab));
      expect(fake.groups()).toEqual(groupsBefore);
      expect(after.filter((tab) => tab.pinned).map((tab) => tab.id)).toEqual(
        before.filter((tab) => tab.pinned).map((tab) => tab.id),
      );
      expect(groupOrder(after)).toEqual(groupOrder(before));
      expect(needsSimilarTabSort(after)).toBe(false);
      for (const { from, to } of moves) expect(to).toBeLessThan(from);
    }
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
