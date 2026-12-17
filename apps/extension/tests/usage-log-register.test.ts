import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { CLEANUP_ALARM_NAME, registerUsageLog } from "../utils/usage-log";
import type { UsageLogRecorder } from "../utils/usage-log/recorder";

function mockRecorder() {
  return {
    recordUrl: vi.fn(async () => {}),
    recordTitle: vi.fn(async () => {}),
    recordActivated: vi.fn(async () => {}),
    recordClosed: vi.fn(async () => {}),
    recordReplaced: vi.fn(async () => {}),
    syncOpenTabs: vi.fn(async () => {}),
    deleteExpired: vi.fn(async () => 0),
  } satisfies UsageLogRecorder;
}

// 直列化キューに積まれた処理がすべて終わるのを待つ
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("registerUsageLog", () => {
  let recorder: ReturnType<typeof mockRecorder>;

  beforeEach(() => {
    fakeBrowser.reset();
    vi.spyOn(fakeBrowser.tabs.onReplaced, "addListener").mockImplementation(() => {});
    recorder = mockRecorder();
    registerUsageLog(fakeBrowser, recorder);
  });

  it("URLが変わったときとタイトルが変わったときに記録する", async () => {
    const tab = { id: 1, windowId: 2, url: "https://example.com", title: "t" };
    await fakeBrowser.tabs.onUpdated.trigger(1, { url: tab.url }, tab as never);
    await fakeBrowser.tabs.onUpdated.trigger(1, { title: "t" }, tab as never);
    await fakeBrowser.tabs.onUpdated.trigger(1, { status: "complete" }, tab as never);
    await flush();

    expect(recorder.recordUrl).toHaveBeenCalledTimes(1);
    expect(recorder.recordTitle).toHaveBeenCalledWith(1, "t");
  });

  it("URLが未確定のまま作られたタブは onUpdated を待つ", async () => {
    await fakeBrowser.tabs.onCreated.trigger({ id: 1, windowId: 2, url: "" } as never);
    await flush();
    expect(recorder.recordUrl).not.toHaveBeenCalled();
  });

  it("アクティブ化と削除を記録する", async () => {
    await fakeBrowser.tabs.onActivated.trigger({ tabId: 1, windowId: 2 });
    await fakeBrowser.tabs.onRemoved.trigger(1, { windowId: 2, isWindowClosing: false });
    await flush();

    expect(recorder.recordActivated).toHaveBeenCalledWith(1);
    expect(recorder.recordClosed).toHaveBeenCalledWith(1);
  });

  it("前の処理が終わるまで次の処理を始めない", async () => {
    const order: string[] = [];
    recorder.recordUrl.mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      order.push("url");
    });
    recorder.recordClosed.mockImplementationOnce(async () => {
      order.push("closed");
    });

    const tab = { id: 1, windowId: 2, url: "https://example.com" };
    await fakeBrowser.tabs.onUpdated.trigger(1, { url: tab.url }, tab as never);
    await fakeBrowser.tabs.onRemoved.trigger(1, { windowId: 2, isWindowClosing: false });
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(order).toEqual(["url", "closed"]);
  });

  it("1件失敗しても後続の処理は続ける", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    recorder.recordActivated.mockRejectedValueOnce(new Error("boom"));

    await fakeBrowser.tabs.onActivated.trigger({ tabId: 1, windowId: 2 });
    await fakeBrowser.tabs.onRemoved.trigger(1, { windowId: 2, isWindowClosing: false });
    await flush();

    expect(recorder.recordClosed).toHaveBeenCalledWith(1);
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("インストール時に開いているタブを取り込み、削除用のアラームを登録する", async () => {
    await fakeBrowser.runtime.onInstalled.trigger({ reason: "install" });
    await flush();

    expect(recorder.syncOpenTabs).toHaveBeenCalledWith(expect.any(Array), "installed");
    expect(await fakeBrowser.alarms.get(CLEANUP_ALARM_NAME)).toBeDefined();
  });

  it.each([
    ["インストール", { reason: "install" as const }],
    ["更新", { reason: "update" as const, previousVersion: "0.0.0" }],
  ])(
    "拡張機能の%sでは、既存の記録を今回のブラウザセッションのものとして扱う",
    async (_, details) => {
      // 以前に記録が始まっていても（storage.session に起動時刻があっても）0 に戻す
      await fakeBrowser.storage.session.set({ usageLogBrowserStartedAt: 123 });
      await fakeBrowser.runtime.onInstalled.trigger(details);
      await flush();

      expect(await fakeBrowser.storage.session.get("usageLogBrowserStartedAt")).toEqual({
        usageLogBrowserStartedAt: 0,
      });
      expect(recorder.syncOpenTabs).toHaveBeenCalledWith(expect.any(Array), "installed");
    },
  );

  it("ブラウザ起動時は起動時の突き合わせを行う", async () => {
    await fakeBrowser.runtime.onStartup.trigger();
    await flush();
    expect(recorder.syncOpenTabs).toHaveBeenCalledWith(expect.any(Array), "startup");
  });

  it("削除用のアラームで古いログを消す", async () => {
    await fakeBrowser.alarms.onAlarm.trigger({
      name: CLEANUP_ALARM_NAME,
      scheduledTime: 0,
      persistAcrossSessions: true,
    });
    await fakeBrowser.alarms.onAlarm.trigger({
      name: "other",
      scheduledTime: 0,
      persistAcrossSessions: true,
    });
    await flush();
    expect(recorder.deleteExpired).toHaveBeenCalledTimes(1);
  });
});
