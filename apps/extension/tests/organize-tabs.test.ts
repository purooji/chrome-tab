import { describe, expect, it, vi } from "vitest";
import {
  activateOpenTab,
  closeOpenTabs,
  listOpenTabs,
  type OrganizeTabsApi,
  reopenClosedTabs,
  sortOpenTabs,
} from "../utils/organize-tabs";

type FakeTab = {
  id?: number;
  index: number;
  windowId: number;
  url?: string;
  title?: string;
  pinned: boolean;
  groupId: number;
  lastAccessed?: number;
  favIconUrl?: string;
};

const REQUESTER = { id: 1, windowId: 10 };

function tab(id: number, index: number, extra: Partial<FakeTab> = {}): FakeTab {
  return {
    id,
    index,
    windowId: 10,
    url: `https://site${id}.example/`,
    title: `タブ${id}`,
    pinned: false,
    groupId: -1,
    lastAccessed: 1000 * id,
    ...extra,
  };
}

/** Webが一覧で見たときのタブ（tab() と同じURL） */
function seen(id: number) {
  return { id, url: `https://site${id}.example/` };
}

/** 指定したタブがあるウィンドウの、タブのAPIのモック */
function fakeApi(tabs: FakeTab[]) {
  let nextId = 100;
  const api = {
    tabs: {
      query: vi.fn(async ({ windowId }: { windowId?: number }) =>
        tabs.filter((t) => t.windowId === windowId),
      ),
      remove: vi.fn(async (_ids: number | number[]) => undefined),
      move: vi.fn(async (_id: number, _props: unknown) => undefined),
      create: vi.fn(async (_props: unknown) => ({ id: nextId++ })),
      group: vi.fn(async (_props: unknown) => 0),
      update: vi.fn(async (_id: number, _props: unknown) => undefined),
    },
  };
  return { api, typed: api as unknown as OrganizeTabsApi };
}

describe("listOpenTabs", () => {
  it("設定ページのウィンドウのタブを左から順に返し、設定ページ自身は含めない", async () => {
    const { typed } = fakeApi([
      tab(3, 2),
      tab(1, 0, { url: "http://localhost:5173/organize" }),
      tab(2, 1, { pinned: true }),
      tab(9, 0, { windowId: 99 }),
    ]);
    expect(await listOpenTabs(typed, REQUESTER)).toEqual([
      { id: 2, title: "タブ2", url: "https://site2.example/", lastAccessed: 2000, pinned: true },
      { id: 3, title: "タブ3", url: "https://site3.example/", lastAccessed: 3000, pinned: false },
    ]);
  });

  it("タイトルが無ければURLを使い、URLの無いタブは含めない", async () => {
    const { typed } = fakeApi([tab(2, 1, { title: "" }), tab(3, 2, { url: undefined })]);
    expect(await listOpenTabs(typed, REQUESTER)).toEqual([
      expect.objectContaining({ id: 2, title: "https://site2.example/" }),
    ]);
  });

  it("使えるファビコンだけを渡す（chrome:// などは渡さない）", async () => {
    const { typed } = fakeApi([
      tab(2, 1, { favIconUrl: "https://site2.example/favicon.ico" }),
      tab(3, 2, { favIconUrl: "chrome://theme/IDR_EXTENSIONS_FAVICON" }),
    ]);
    const [withIcon, withoutIcon] = await listOpenTabs(typed, REQUESTER);
    expect(withIcon?.favIconUrl).toBe("https://site2.example/favicon.ico");
    expect(withoutIcon).not.toHaveProperty("favIconUrl");
  });
});

describe("closeOpenTabs", () => {
  it("選んだタブを閉じ、開き直すための情報を返す", async () => {
    const { api, typed } = fakeApi([tab(1, 0), tab(2, 1), tab(3, 2, { groupId: 5 })]);
    expect(await closeOpenTabs(typed, REQUESTER, [seen(2), seen(3)])).toEqual({
      closed: [
        { url: "https://site2.example/", windowId: 10, index: 1, groupId: -1 },
        { url: "https://site3.example/", windowId: 10, index: 2, groupId: 5 },
      ],
      skipped: 0,
    });
    expect(api.tabs.remove).toHaveBeenCalledWith([2, 3]);
  });

  it("一覧で見たときからページが変わったタブは閉じずに、数を返す（#88）", async () => {
    const { api, typed } = fakeApi([
      tab(2, 1, { url: "https://site2.example/other" }),
      tab(3, 2, { url: "https://site3.example/#section" }),
    ]);
    expect(await closeOpenTabs(typed, REQUESTER, [seen(2), seen(3)])).toEqual({
      // `#` から後ろの違い（ページ内の移動）は、同じページとみなして閉じる
      closed: [{ url: "https://site3.example/#section", windowId: 10, index: 2, groupId: -1 }],
      skipped: 1,
    });
    expect(api.tabs.remove).toHaveBeenCalledWith([3]);
  });

  it("設定ページ自身・ピン留め・別のウィンドウのタブは閉じない", async () => {
    const { api, typed } = fakeApi([
      tab(1, 0),
      tab(2, 1, { pinned: true }),
      tab(9, 0, { windowId: 99 }),
    ]);
    expect(await closeOpenTabs(typed, REQUESTER, [seen(1), seen(2), seen(9)])).toEqual({
      closed: [],
      skipped: 0,
    });
    expect(api.tabs.remove).not.toHaveBeenCalled();
  });
});

describe("reopenClosedTabs", () => {
  it("このウィンドウの http / https のタブだけを開き直す", async () => {
    const { api, typed } = fakeApi([tab(1, 0)]);
    await reopenClosedTabs(typed, REQUESTER, [
      { url: "https://a.example/", windowId: 10, index: 1, groupId: -1 },
      { url: "chrome://settings/", windowId: 10, index: 2, groupId: -1 },
      { url: "https://b.example/", windowId: 99, index: 0, groupId: -1 },
    ]);
    expect(api.tabs.create).toHaveBeenCalledTimes(1);
    expect(api.tabs.create).toHaveBeenCalledWith({
      url: "https://a.example/",
      windowId: 10,
      index: 1,
      active: false,
    });
  });
});

describe("sortOpenTabs", () => {
  it("設定ページのウィンドウの似たタブを隣り合わせにする", async () => {
    const { api, typed } = fakeApi([
      tab(1, 0, { url: "https://a.example/1" }),
      tab(2, 1, { url: "https://b.example/" }),
      tab(3, 2, { url: "https://a.example/2" }),
    ]);
    await sortOpenTabs(typed, REQUESTER);
    expect(api.tabs.query).toHaveBeenCalledWith({ windowId: 10 });
    expect(api.tabs.move).toHaveBeenCalled();
  });
});

describe("activateOpenTab", () => {
  it("このウィンドウのタブに切り替える", async () => {
    const { api, typed } = fakeApi([tab(1, 0), tab(2, 1)]);
    expect(await activateOpenTab(typed, REQUESTER, 2)).toBe(true);
    expect(api.tabs.update).toHaveBeenCalledWith(2, { active: true });
  });

  it("別のウィンドウのタブには切り替えない", async () => {
    const { api, typed } = fakeApi([tab(9, 0, { windowId: 99 })]);
    expect(await activateOpenTab(typed, REQUESTER, 9)).toBe(false);
    expect(api.tabs.update).not.toHaveBeenCalled();
  });
});
