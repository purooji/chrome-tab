import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import background from "../entrypoints/background";

describe("プリセットの初期化", () => {
  beforeEach(() => {
    fakeBrowser.reset();
    // fake-browser ではサイドパネルの設定を保存できないため、呼び出しをモックする。
    vi.spyOn(fakeBrowser.sidePanel, "setPanelBehavior").mockResolvedValue(undefined);
    // fake-browser は tabs.onReplaced を実装していないため、登録だけ受け付ける
    vi.spyOn(fakeBrowser.tabs.onReplaced, "addListener").mockImplementation(() => {});
    vi.spyOn(fakeBrowser.runtime.onMessageExternal, "addListener").mockImplementation(() => {});
    background.main();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("初回インストールで空のプリセットを保存する", async () => {
    await fakeBrowser.runtime.onInstalled.trigger({ reason: "install" });

    expect(await fakeBrowser.storage.local.get("presets")).toEqual({ presets: [] });
  });

  it("拡張機能を更新しても登録済みのプリセットを保持する", async () => {
    const presets = [{ label: "自分のプリセット", count: 1 }];
    await fakeBrowser.storage.local.set({ presets });

    await fakeBrowser.runtime.onInstalled.trigger({ reason: "update", previousVersion: "0.0.0" });

    expect(await fakeBrowser.storage.local.get("presets")).toEqual({ presets });
  });
});
