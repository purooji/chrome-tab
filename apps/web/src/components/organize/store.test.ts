import { DEFAULT_EXTENSION_SETTINGS } from "@tab-tidy/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { updateExtensionSettings } from "../../lib/extension";
import { getOrganizeState, organizeActions } from "./store";
import { isProtected } from "./tabs";

vi.mock("../../lib/extension", () => ({
  activateBrowserTab: vi.fn(),
  closeBrowserTabs: vi.fn(),
  fetchOpenTabs: vi.fn(),
  reopenBrowserTabs: vi.fn(),
  sortBrowserTabs: vi.fn(),
  updateExtensionSettings: vi.fn(),
}));

const update = vi.mocked(updateExtensionSettings);
const gmail = {
  id: "1",
  title: "Gmail",
  url: "https://mail.google.com/mail/u/0",
  lastViewedAt: 0,
};

afterEach(async () => {
  update.mockReset();
  // 次のテストのために、守るサイトを空に戻す
  update.mockImplementation(async ({ protectedSites = [] }) => ({
    ...DEFAULT_EXTENSION_SETTINGS,
    protectedSites,
  }));
  for (const site of getOrganizeState().protectedSites) {
    await organizeActions.removeProtectedSite(site);
  }
});

describe("addProtectedSite（開いているタブの「守る」・「＋ サイトを追加」。#104）", () => {
  it("拡張機能に保存し、そのサイトのタブが守られる", async () => {
    update.mockImplementation(async ({ protectedSites = [] }) => ({
      ...DEFAULT_EXTENSION_SETTINGS,
      protectedSites,
    }));
    await organizeActions.addProtectedSite("mail.google.com");

    expect(update).toHaveBeenCalledWith({ protectedSites: ["mail.google.com"] });
    const { protectedSites } = getOrganizeState();
    expect(protectedSites).toEqual(["mail.google.com"]);
    expect(isProtected(gmail, { sites: protectedSites })).toBe(true);
  });

  it("保存できなかったら、守るサイトを元に戻して失敗を投げる（画面で通知を出すため）", async () => {
    update.mockRejectedValue(new Error("保存できませんでした"));
    await expect(organizeActions.addProtectedSite("mail.google.com")).rejects.toThrow();

    const { protectedSites } = getOrganizeState();
    expect(protectedSites).toEqual([]);
    expect(isProtected(gmail, { sites: protectedSites })).toBe(false);
  });
});
