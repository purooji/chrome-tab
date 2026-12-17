import { describe, expect, it, vi } from "vitest";
import { type ReopenTabsApi, reopenTabs, snapshotTabs } from "../utils/reopen-tabs";

describe("snapshotTabs", () => {
  it("URLとウィンドウの分かるタブだけを記録する", () => {
    expect(
      snapshotTabs([
        { url: "https://a.com/", windowId: 1, index: 2, groupId: 5 },
        { url: undefined, windowId: 1, index: 3 },
        { url: "https://b.com/", windowId: 1, index: 4 },
      ]),
    ).toEqual([
      { url: "https://a.com/", windowId: 1, index: 2, groupId: 5 },
      { url: "https://b.com/", windowId: 1, index: 4, groupId: -1 },
    ]);
  });
});

describe("reopenTabs", () => {
  it("左のタブから順に、元の位置に開き直し、元のグループに戻す", async () => {
    let nextId = 100;
    const create = vi.fn(async (_props: unknown) => ({ id: nextId++ }));
    const group = vi.fn(async () => 5);
    const api = { tabs: { create, group } } as unknown as ReopenTabsApi;

    await reopenTabs(api, [
      { url: "https://b.com/", windowId: 1, index: 4, groupId: -1 },
      { url: "https://a.com/", windowId: 1, index: 2, groupId: 5 },
    ]);

    expect(create.mock.calls.map(([props]) => props)).toEqual([
      { url: "https://a.com/", windowId: 1, index: 2, active: false },
      { url: "https://b.com/", windowId: 1, index: 4, active: false },
    ]);
    expect(group).toHaveBeenCalledTimes(1);
    expect(group).toHaveBeenCalledWith({ groupId: 5, tabIds: 100 });
  });

  it("グループに戻せなくても、タブは開き直す", async () => {
    const create = vi.fn(async () => ({ id: 1 }));
    const group = vi.fn(async () => {
      throw new Error("No group with id: 5");
    });
    const api = { tabs: { create, group } } as unknown as ReopenTabsApi;

    await expect(
      reopenTabs(api, [{ url: "https://a.com/", windowId: 1, index: 0, groupId: 5 }]),
    ).resolves.toBeUndefined();
    expect(create).toHaveBeenCalledTimes(1);
  });
});
