import { afterEach, describe, expect, it, vi } from "vitest";
import {
  activateBrowserTab,
  closeBrowserTabs,
  dismissPresetSuggestion,
  fetchExtensionSettings,
  fetchOpenTabs,
  fetchPresetSuggestions,
  reopenBrowserTabs,
  sortBrowserTabs,
  updateExtensionSettings,
} from "./extension";

const suggestion = {
  id: "a.example b.example",
  name: "a.example + b.example",
  groupKeys: ["a.example", "b.example"],
  urls: ["https://a.example", "https://b.example"],
  support: 3,
  lastSeenAt: 1000,
};

type Runtime = { sendMessage: ReturnType<typeof vi.fn>; lastError?: { message: string } };

/** chrome.runtime.sendMessage を、指定した応答を返すものに差し替える */
function stubRuntime(respond: (message: unknown) => unknown, lastError?: string): Runtime {
  const runtime: Runtime = {
    sendMessage: vi.fn((_id: string, message: unknown, callback: (r: unknown) => void) => {
      runtime.lastError = lastError ? { message: lastError } : undefined;
      callback(respond(message));
    }),
  };
  vi.stubGlobal("chrome", { runtime });
  return runtime;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchPresetSuggestions", () => {
  it("拡張機能に既存のプリセットを送り、候補を受け取る", async () => {
    const runtime = stubRuntime(() => ({ ok: true, suggestions: [suggestion] }));

    await expect(fetchPresetSuggestions([{ urls: ["https://c.example"] }])).resolves.toEqual([
      suggestion,
    ]);
    expect(runtime.sendMessage).toHaveBeenCalledWith(
      "jddhkadomjaibjoehadkemlcjdignpoj",
      {
        type: "get-preset-suggestions",
        existingPresets: [{ urls: ["https://c.example"] }],
        limit: 3,
      },
      expect.any(Function),
    );
  });

  it("chrome.runtime が無い（拡張機能が入っていない・Chrome以外）ときは null", async () => {
    await expect(fetchPresetSuggestions([])).resolves.toBeNull();
  });

  it("拡張機能に接続できない（lastError）ときは null", async () => {
    stubRuntime(() => undefined, "Could not establish connection.");
    await expect(fetchPresetSuggestions([])).resolves.toBeNull();
  });

  it("拡張機能がエラーを返したら、そのメッセージで失敗する", async () => {
    stubRuntime(() => ({ ok: false, error: "おすすめを取得できませんでした" }));
    await expect(fetchPresetSuggestions([])).rejects.toThrow("おすすめを取得できませんでした");
  });

  it("応答の形式が不正なら失敗する", async () => {
    stubRuntime(() => ({ ok: true, suggestions: [{ id: 1 }] }));
    await expect(fetchPresetSuggestions([])).rejects.toThrow("形式が不正");
  });
});

describe("dismissPresetSuggestion", () => {
  it("非表示にする候補のIDを送る", async () => {
    const runtime = stubRuntime(() => ({ ok: true }));
    await dismissPresetSuggestion(suggestion.id);
    expect(runtime.sendMessage.mock.calls[0]?.[1]).toEqual({
      type: "dismiss-preset-suggestion",
      id: suggestion.id,
    });
  });

  it("拡張機能に接続できなければ失敗する", async () => {
    await expect(dismissPresetSuggestion(suggestion.id)).rejects.toThrow("接続できませんでした");
  });
});

describe("fetchExtensionSettings", () => {
  it("拡張機能に保存されている設定を受け取る", async () => {
    const runtime = stubRuntime(() => ({ ok: true, settings: { unusedTabDays: 14 } }));
    // 守るサイト・グループの設定が無かったころの拡張機能の応答も読める（空・オフとして扱う）
    await expect(fetchExtensionSettings()).resolves.toEqual({
      unusedTabDays: 14,
      protectedSites: [],
      groupSimilarTabs: false,
      viewMinutes: 1,
    });
    expect(runtime.sendMessage.mock.calls[0]?.[1]).toEqual({ type: "get-settings" });
  });

  it("拡張機能が入っていないときは null", async () => {
    await expect(fetchExtensionSettings()).resolves.toBeNull();
  });

  it("応答の形式が不正なら失敗する", async () => {
    stubRuntime(() => ({ ok: true, settings: { unusedTabDays: "7" } }));
    await expect(fetchExtensionSettings()).rejects.toThrow("形式が不正");
  });
});

describe("updateExtensionSettings", () => {
  it("変える項目を送り、保存後の設定を受け取る", async () => {
    const runtime = stubRuntime(() => ({
      ok: true,
      settings: { unusedTabDays: 3, protectedSites: [], groupSimilarTabs: true, viewMinutes: 1 },
    }));
    await expect(
      updateExtensionSettings({ groupSimilarTabs: true, viewMinutes: 1 }),
    ).resolves.toEqual({
      unusedTabDays: 3,
      protectedSites: [],
      groupSimilarTabs: true,
      viewMinutes: 1,
    });
    expect(runtime.sendMessage.mock.calls[0]?.[1]).toEqual({
      type: "update-settings",
      settings: { groupSimilarTabs: true, viewMinutes: 1 },
    });
  });

  it("拡張機能に接続できなければ失敗する", async () => {
    await expect(updateExtensionSettings({ unusedTabDays: 3 })).rejects.toThrow(
      "接続できませんでした",
    );
  });
});

describe("タブの整理", () => {
  const browserTab = {
    id: 2,
    title: "A",
    url: "https://a.example/",
    lastAccessed: 5,
    pinned: false,
  };
  const closed = { url: "https://a.example/", windowId: 10, index: 1, groupId: -1 };

  it("開いているタブと、見ていないタブとみなす日数・守るサイトを受け取る", async () => {
    const runtime = stubRuntime(() => ({
      ok: true,
      tabs: [browserTab],
      unusedTabDays: 14,
      protectedSites: ["mail.google.com"],
    }));
    await expect(fetchOpenTabs()).resolves.toEqual({
      tabs: [browserTab],
      unusedTabDays: 14,
      protectedSites: ["mail.google.com"],
    });
    expect(runtime.sendMessage.mock.calls[0]?.[1]).toEqual({ type: "get-open-tabs" });
  });

  it("拡張機能が入っていないときは null", async () => {
    await expect(fetchOpenTabs()).resolves.toBeNull();
  });

  it("閉じるタブのIDとURLを送り、開き直すための情報と閉じなかった数を受け取る", async () => {
    const runtime = stubRuntime(() => ({ ok: true, closed: [closed], skipped: 1 }));
    const tabs = [
      { id: 2, url: "https://a.example/" },
      { id: 3, url: "https://b.example/" },
    ];
    await expect(closeBrowserTabs(tabs)).resolves.toEqual({ closed: [closed], skipped: 1 });
    expect(runtime.sendMessage.mock.calls[0]?.[1]).toEqual({ type: "close-tabs", tabs });
  });

  it("閉じなかった数が無い返事（古い拡張機能）は 0 とみなす", async () => {
    stubRuntime(() => ({ ok: true, closed: [closed] }));
    await expect(closeBrowserTabs([{ id: 2, url: "https://a.example/" }])).resolves.toEqual({
      closed: [closed],
      skipped: 0,
    });
  });

  it("開き直す・並べ替える・切り替えるを頼む", async () => {
    const runtime = stubRuntime(() => ({ ok: true }));
    await reopenBrowserTabs([closed]);
    await sortBrowserTabs();
    await activateBrowserTab(2);
    expect(runtime.sendMessage.mock.calls.map((call) => call[1])).toEqual([
      { type: "reopen-tabs", tabs: [closed] },
      { type: "sort-similar-tabs" },
      { type: "activate-tab", tabId: 2 },
    ]);
  });

  it("拡張機能がエラーを返したら、そのメッセージで失敗する", async () => {
    stubRuntime(() => ({ ok: false, error: "タブを閉じられませんでした" }));
    await expect(closeBrowserTabs([{ id: 2, url: "https://a.example/" }])).rejects.toThrow(
      "タブを閉じられませんでした",
    );
  });

  it("拡張機能に接続できなければ失敗する", async () => {
    await expect(sortBrowserTabs()).rejects.toThrow("接続できませんでした");
  });
});
