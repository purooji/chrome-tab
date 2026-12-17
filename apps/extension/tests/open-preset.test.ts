import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { handleOpenPreset } from "../entrypoints/background";
import { type OpenPresetApi, openPresetInNewWindow } from "../utils/open-preset";

function createApi() {
  const api = {
    windows: {
      create: vi.fn(async ({ url }: { url?: string | string[] }) => ({
        id: 10,
        tabs: (Array.isArray(url) ? url : [url]).map((_, index) => ({ id: 100 + index })),
      })),
    },
    tabs: { group: vi.fn(async () => 7) },
    tabGroups: { update: vi.fn(async () => ({})) },
  };
  return api;
}

describe("openPresetInNewWindow", () => {
  it("開けるURLだけで非フォーカスのウィンドウを作り、プリセット名でグループ化する", async () => {
    const api = createApi();

    const result = await openPresetInNewWindow(api as unknown as OpenPresetApi, {
      name: "仕事",
      urls: ["https://a.example", "chrome://settings", "https://b.example"],
    });

    expect(result).toEqual({ windowId: 10 });
    expect(api.windows.create).toHaveBeenCalledWith({
      url: ["https://a.example", "https://b.example"],
      focused: false,
    });
    expect(api.tabs.group).toHaveBeenCalledWith({
      tabIds: [100, 101],
      createProperties: { windowId: 10 },
    });
    expect(api.tabGroups.update).toHaveBeenCalledWith(7, { title: "仕事" });
  });

  it("開けるURLが無ければウィンドウを作らずに失敗する", async () => {
    const api = createApi();

    await expect(
      openPresetInNewWindow(api as unknown as OpenPresetApi, {
        name: "空",
        urls: ["chrome://settings"],
      }),
    ).rejects.toThrow();
    expect(api.windows.create).not.toHaveBeenCalled();
  });

  it("グループ化に失敗したらエラーを伝える", async () => {
    const api = createApi();
    api.tabs.group.mockRejectedValueOnce(new Error("boom"));

    await expect(
      openPresetInNewWindow(api as unknown as OpenPresetApi, {
        name: "仕事",
        urls: ["https://a.example"],
      }),
    ).rejects.toThrow("boom");
    expect(api.tabGroups.update).not.toHaveBeenCalled();
  });
});

describe("handleOpenPreset", () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.restoreAllMocks();
  });

  it("形式が不正なメッセージは開かずに失敗を返す", async () => {
    const create = vi.spyOn(fakeBrowser.windows, "create");

    expect(await handleOpenPreset({ type: "open-preset", name: "x", urls: "nope" })).toEqual({
      ok: false,
      error: expect.any(String),
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("開けるURLが無ければ失敗を返す", async () => {
    expect(
      await handleOpenPreset({ type: "open-preset", name: "x", urls: ["javascript:alert(1)"] }),
    ).toEqual({ ok: false, error: expect.any(String) });
  });
});
