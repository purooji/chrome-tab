import { describe, expect, it, vi } from "vitest";
import {
  clusterSimilarTabs,
  needsSimilarTabSort,
  planSimilarTabSort,
  retryWhileDragging,
  type SimilarTabsApi,
  type SortableTab,
  similarTabKey,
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
// #70：持ち主（パスの先頭）が違っても、同じ github.com なら似たタブ
const GH_OTHER = "https://github.com/muds-hackathon-2026-7-11/muds-hackathon-2026-7-11";
const NOTION = "https://www.notion.so/team/page";
const NOTION2 = "https://www.notion.so/team/other";
const DOCS = "https://docs.google.com/document/d/1";
const EXAMPLE = "https://example.com/";

const ids = (tabs: readonly { id?: number }[]) => tabs.map((tab) => tab.id);

describe("similarTabKey", () => {
  it("サイト（ホスト名）で判定する。パスの先頭が違っても同じ github.com", () => {
    const [gh, other] = withIndex(strip([1, GH], [2, GH_OTHER]));
    expect(similarTabKey(gh as SortableTab)).toBe("github.com");
    expect(similarTabKey(other as SortableTab)).toBe("github.com");
  });

  it("www. は区別せず、ポートは区別する", () => {
    const tabs = withIndex(
      strip(
        [1, "https://www.notion.so/a"],
        [2, "https://notion.so/b"],
        [3, "http://localhost:3000/"],
        [4, "http://localhost:5173/"],
      ),
    );
    expect(tabs.map(similarTabKey)).toEqual([
      "notion.so",
      "notion.so",
      "localhost:3000",
      "localhost:5173",
    ]);
  });

  it("ホスト名が無いURLは、そのタブだけのキーにする", () => {
    const [blank, empty] = withIndex(strip([1, "about:blank"], [2, ""]));
    expect(similarTabKey(blank as SortableTab)).toBe("tab:1");
    expect(similarTabKey(empty as SortableTab)).toBe("tab:2");
  });
});

describe("clusterSimilarTabs", () => {
  it("タブの多いサイトから並べる。同じ数なら元々左にあったサイトが先", () => {
    const tabs = withIndex(
      strip([1, NOTION], [2, DOCS], [3, GH], [4, NOTION2], [5, GH_OTHER], [6, GH2], [7, EXAMPLE]),
    );
    // GitHub 3枚 → Notion 2枚 → Docs 1枚 → example.com 1枚
    expect(clusterSimilarTabs(tabs).map(ids)).toEqual([[3, 6, 5], [1, 4], [2], [7]]);
  });

  it("塊の中では、パスの先頭（リポジトリの持ち主など）が同じタブを隣に寄せる", () => {
    const tabs = withIndex(strip([1, GH], [2, GH_OTHER], [3, GH2], [4, GH_OTHER]));
    expect(clusterSimilarTabs(tabs).map(ids)).toEqual([[1, 3, 2, 4]]);
  });

  it("chrome:// やURLの無いタブも扱える", () => {
    const tabs = withIndex(
      strip([1, "chrome://newtab/"], [2, GH], [3, ""], [4, "chrome://newtab/"]),
    );
    expect(clusterSimilarTabs(tabs).map(ids)).toEqual([[1, 4], [2], [3]]);
  });
});

describe("planSimilarTabSort", () => {
  it("多い順に並んでいれば何もしない", () => {
    expect(
      planSimilarTabSort(withIndex(strip([1, GH], [2, GH_OTHER], [3, NOTION], [4, DOCS]))),
    ).toEqual({ moves: [] });
  });

  it("隣り合っていても、少ないサイトが左にあれば並べ替える", () => {
    const plan = planSimilarTabSort(withIndex(strip([1, NOTION], [2, GH], [3, GH_OTHER])));
    expect(plan.moves).toEqual([
      { tabId: 2, index: 0 },
      { tabId: 3, index: 1 },
    ]);
  });

  it("ピン留めタブは動かさず、その分だけ位置をずらす", () => {
    const plan = planSimilarTabSort(
      withIndex(strip([1, NOTION, NONE, true], [2, GH], [3, NOTION], [4, GH2])),
    );
    expect(plan.moves).toEqual([{ tabId: 4, index: 2 }]);
  });

  it("似たタブが無く、多い順も変わらなければ、グループをはさんでいても何もしない", () => {
    const plan = planSimilarTabSort(withIndex(strip([1, GH], [2, DOCS, 10], [3, NOTION])));
    expect(plan.moves).toEqual([]);
  });

  it("グループの内と外にある同じサイトのタブは、別の塊として扱う", () => {
    const plan = planSimilarTabSort(withIndex(strip([1, GH], [2, GH2, 10], [3, NOTION])));
    expect(plan.moves).toEqual([]);
  });
});

describe("needsSimilarTabSort", () => {
  it("似たタブが離れている・少ないサイトが左にあれば並べ替えが必要", () => {
    expect(needsSimilarTabSort(withIndex(strip([1, GH], [2, NOTION], [3, GH_OTHER])))).toBe(true);
    expect(needsSimilarTabSort(withIndex(strip([1, NOTION], [2, GH], [3, GH2])))).toBe(true);
  });

  it("多い順に並んでいる・タブが1枚・ピン留めだけなら不要", () => {
    expect(needsSimilarTabSort(withIndex(strip([1, GH], [2, GH2], [3, NOTION])))).toBe(false);
    expect(needsSimilarTabSort(withIndex(strip([1, GH])))).toBe(false);
    expect(
      needsSimilarTabSort(withIndex(strip([1, GH, NONE, true], [2, NOTION, NONE, true]))),
    ).toBe(false);
  });
});

describe("sortSimilarTabs", () => {
  it("#70：持ち主が違う GitHub のタブも隣り合わせ、多いサイトから左に並べる", async () => {
    const fake = fakeApi(
      strip([1, NOTION], [2, GH], [3, DOCS], [4, GH_OTHER], [5, NOTION2], [6, GH2]),
    );
    await sortSimilarTabs(fake.api, 1, noWait);
    // GitHub 3枚（purooji の2枚を隣に）→ Notion 2枚 → Docs
    expect(fake.order()).toEqual([2, 6, 4, 1, 5, 3]);
  });

  it("並んでいればタブを動かさない", async () => {
    const fake = fakeApi(strip([1, GH], [2, GH2], [3, NOTION]));
    await sortSimilarTabs(fake.api, 1, noWait);
    expect(fake.mock.tabs.move).not.toHaveBeenCalled();
  });

  it("ピン留めタブはそのまま左端に残す", async () => {
    const fake = fakeApi(strip([1, NOTION, NONE, true], [2, GH], [3, NOTION], [4, GH2]));
    await sortSimilarTabs(fake.api, 1, noWait);
    expect(fake.order()).toEqual([1, 2, 4, 3]);
  });

  it("グループは元の位置の近くの、塊の切れ目に残り、所属は変わらない", async () => {
    const fake = fakeApi(
      strip([1, NOTION], [2, GH], [3, DOCS, 10], [4, DOCS, 10], [5, GH_OTHER], [6, GH2]),
    );
    const before = fake.groups();

    await sortSimilarTabs(fake.api, 1, noWait);

    // グループ外：GitHub 3枚 → Notion 1枚。グループは元々グループ外2枚の後ろにあったので、
    // 2枚目以降で最初の塊の切れ目（GitHub の塊の後ろ）に来る。GitHub の塊は分断しない
    expect(fake.order()).toEqual([2, 6, 5, 3, 4, 1]);
    expect(fake.groups()).toEqual(before);
  });

  it("グループの中も多い順に並べ、所属は変わらない", async () => {
    const fake = fakeApi(
      strip(
        [1, GH],
        [2, NOTION],
        // グループ10：Docs 1枚、GitHub 2枚
        [3, DOCS, 10],
        [4, GH, 10],
        [5, GH_OTHER, 10],
        [6, GH2],
        [7, NOTION],
      ),
    );
    const before = fake.groups();

    await sortSimilarTabs(fake.api, 1, noWait);

    // グループ外：GitHub 2枚と Notion 2枚は同数なので、元々左にあった GitHub が先。
    // グループ（元々グループ外2枚の後ろ）は GitHub の塊の後ろ。中は GitHub 2枚 → Docs
    expect(fake.order()).toEqual([1, 6, 4, 5, 3, 2, 7]);
    expect(fake.groups()).toEqual(before);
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
  it("似たタブが多い順に隣り合い、所属・グループの並び・ピン留めは変わらない", async () => {
    let seed = 1;
    const random = (n: number) => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return Math.floor((seed / 2_147_483_648) * n);
    };
    const sites = [
      "https://a.example/x",
      "https://a.example/y",
      "https://b.example/y",
      "https://c.example/z",
      GH,
      GH_OTHER,
      "chrome://newtab/",
    ];
    const site = () => sites[random(sites.length)] as string;
    const groupOrder = (tabs: SortableTab[]) => [
      ...new Set(tabs.filter((tab) => tab.groupId !== NONE).map((tab) => tab.groupId)),
    ];

    /** 並び（ピン留めを除く）を、グループ外・各グループごとに見て、塊が連続し多い順か */
    function expectSortedClusters(tabs: SortableTab[]) {
      const unpinned = tabs.filter((tab) => !tab.pinned);
      for (const groupId of new Set(unpinned.map((tab) => tab.groupId))) {
        const positions = unpinned.flatMap((tab, i) => (tab.groupId === groupId ? [i] : []));
        const keys = positions.map((i) => similarTabKey(unpinned[i] as SortableTab));
        // 同じ塊は連続した位置にある（グループ外の塊も、グループに分断されない）
        for (const key of new Set(keys)) {
          const at = positions.filter((_, k) => keys[k] === key);
          expect(at).toEqual(at.map((_, k) => (at[0] ?? 0) + k));
        }
        // 塊の大きさは多い順
        const sizes = [...new Set(keys)].map((key) => keys.filter((k) => k === key).length);
        expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
      }
    }

    for (let round = 0; round < 300; round++) {
      // ピン留めのあとに、グループ外のタブとタブグループ（同じグループは連続）を混ぜて並べる
      const rows: [number, string, number?, boolean?][] = [];
      let id = 1;
      for (let i = random(3); i > 0; i--) rows.push([id++, site(), NONE, true]);
      for (let block = 2 + random(5); block > 0; block--) {
        const groupId = random(2) === 0 ? NONE : 100 + block;
        for (let i = 1 + random(5); i > 0; i--) rows.push([id++, site(), groupId]);
      }
      const before = withIndex(strip(...rows));
      const fake = fakeApi(strip(...rows));
      const groupsBefore = fake.groups();

      await sortSimilarTabs(fake.api, 1, noWait);

      const byId = new Map(before.map((tab) => [tab.id, tab]));
      const after = withIndex(fake.order().map((tabId) => byId.get(tabId) as FakeTab));
      expect(fake.groups()).toEqual(groupsBefore);
      expect(after.filter((tab) => tab.pinned).map((tab) => tab.id)).toEqual(
        before.filter((tab) => tab.pinned).map((tab) => tab.id),
      );
      expect(groupOrder(after)).toEqual(groupOrder(before));
      expectSortedClusters(after);
      expect(needsSimilarTabSort(after)).toBe(false);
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
