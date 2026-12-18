import { describe, expect, it, vi } from "vitest";
import {
  groupSimilarTabs,
  needsSimilarTabOrganize,
  organizeSimilarTabs,
  planSimilarTabGroups,
  type SimilarTabGroupsApi,
} from "../utils/group-similar-tabs";
import { TAB_GROUP_ID_NONE } from "../utils/similar-tabs";

const NONE = TAB_GROUP_ID_NONE;

type FakeTab = { id: number; url: string; groupId: number; pinned: boolean; index: number };

/** タブを [id, URL, groupId?, pinned?] の配列から、左から順に作る */
function strip(...rows: [number, string, number?, boolean?][]): FakeTab[] {
  return rows.map(([id, url, groupId = NONE, pinned = false], index) => ({
    id,
    url,
    groupId,
    pinned,
    index,
  }));
}

/** tabs.group で選んだタブを新しいグループに入れる模擬API */
function fakeApi(tabs: FakeTab[], options: { withTabGroups?: boolean; failTimes?: number } = {}) {
  let nextGroup = 100;
  let failures = options.failTimes ?? 0;
  const api = {
    tabs: {
      query: vi.fn(async () => tabs.map((tab) => ({ ...tab }))),
      move: vi.fn(async () => []),
      group: vi.fn(async ({ tabIds }: { tabIds: number[] }) => {
        if (failures > 0) {
          failures--;
          throw new Error("Tabs cannot be edited right now (user may be dragging a tab).");
        }
        const groupId = nextGroup++;
        for (const tab of tabs) if (tabIds.includes(tab.id)) tab.groupId = groupId;
        return groupId;
      }),
    },
    tabGroups:
      options.withTabGroups === false ? undefined : { update: vi.fn(async () => undefined) },
  };
  return { api, typed: api as unknown as SimilarTabGroupsApi };
}

const noWait = async () => undefined;

describe("planSimilarTabGroups", () => {
  it("同じサイトのタブが2つ以上あれば、サイトごとに1つのグループにする（www. は同じサイト）", () => {
    const tabs = strip(
      [1, "https://github.com/a"],
      [2, "https://www.github.com/b"],
      [3, "https://example.com/"],
      [4, "https://docs.google.com/x"],
      [5, "https://docs.google.com/y"],
    );
    expect(planSimilarTabGroups(tabs)).toEqual([
      { site: "github.com", tabIds: [1, 2] },
      { site: "docs.google.com", tabIds: [4, 5] },
    ]);
  });

  it("ピン留め・すでにグループに入っているタブ・サイトが分からないタブはまとめない", () => {
    const tabs = strip(
      [1, "https://github.com/a", NONE, true],
      [2, "https://github.com/b"],
      [3, "https://github.com/c", 7],
      [4, "about:blank"],
      [5, "about:blank"],
    );
    expect(planSimilarTabGroups(tabs)).toEqual([]);
  });
});

describe("needsSimilarTabOrganize", () => {
  const sorted = strip([1, "https://github.com/a"], [2, "https://github.com/b"]);

  it("並べ替え済みでも、グループにまとめる設定ならまだやることがある", () => {
    expect(needsSimilarTabOrganize(sorted, false)).toBe(false);
    expect(needsSimilarTabOrganize(sorted, true)).toBe(true);
  });

  it("まとめ終わっていれば、やることはない", () => {
    const grouped = strip([1, "https://github.com/a", 9], [2, "https://github.com/b", 9]);
    expect(needsSimilarTabOrganize(grouped, true)).toBe(false);
  });
});

describe("groupSimilarTabs", () => {
  it("グループを作り、サイト名を付ける", async () => {
    const { api, typed } = fakeApi(
      strip([1, "https://github.com/a"], [2, "https://github.com/b"], [3, "https://example.com/"]),
    );
    expect(await groupSimilarTabs(typed, 10, noWait)).toBe(1);
    expect(api.tabs.group).toHaveBeenCalledWith({
      tabIds: [1, 2],
      createProperties: { windowId: 10 },
    });
    expect(api.tabGroups?.update).toHaveBeenCalledWith(100, { title: "github.com" });
  });

  it("tabGroups の権限が無い版では、名前を付けずにグループだけ作る", async () => {
    const { api, typed } = fakeApi(
      strip([1, "https://github.com/a"], [2, "https://github.com/b"]),
      {
        withTabGroups: false,
      },
    );
    expect(await groupSimilarTabs(typed, 10, noWait)).toBe(1);
    expect(api.tabs.group).toHaveBeenCalledTimes(1);
  });

  it("タブをドラッグしている間は、少し待ってやり直す", async () => {
    const { api, typed } = fakeApi(
      strip([1, "https://github.com/a"], [2, "https://github.com/b"]),
      {
        failTimes: 2,
      },
    );
    expect(await groupSimilarTabs(typed, 10, noWait)).toBe(1);
    expect(api.tabs.group).toHaveBeenCalledTimes(3);
  });
});

describe("organizeSimilarTabs", () => {
  it("設定がオフなら、並べ替えだけでグループは作らない", async () => {
    const { api, typed } = fakeApi(strip([1, "https://github.com/a"], [2, "https://github.com/b"]));
    expect(await organizeSimilarTabs(typed, 10, false, noWait)).toBe(0);
    expect(api.tabs.group).not.toHaveBeenCalled();
  });

  it("設定がオンなら、並べ替えのあとにグループにまとめる", async () => {
    const { api, typed } = fakeApi(strip([1, "https://github.com/a"], [2, "https://github.com/b"]));
    expect(await organizeSimilarTabs(typed, 10, true, noWait)).toBe(1);
    expect(api.tabs.group).toHaveBeenCalledTimes(1);
  });
});
