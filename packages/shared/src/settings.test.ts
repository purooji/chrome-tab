import { describe, expect, it } from "vitest";
import { externalRequestSchema } from "./preset-suggestion";
import { DEFAULT_EXTENSION_SETTINGS, parseExtensionSettings } from "./settings";

describe("parseExtensionSettings", () => {
  it("保存された値を読む", () => {
    expect(parseExtensionSettings({ unusedTabDays: 14 })).toEqual({
      unusedTabDays: 14,
      protectedSites: [],
      groupSimilarTabs: false,
      viewMinutes: 1,
    });
    expect(
      parseExtensionSettings({
        unusedTabDays: 3,
        protectedSites: ["mail.google.com"],
        groupSimilarTabs: true,
      }),
    ).toEqual({
      unusedTabDays: 3,
      protectedSites: ["mail.google.com"],
      groupSimilarTabs: true,
      viewMinutes: 1,
    });
  });

  it("壊れている項目だけ、はじめの値にする", () => {
    expect(
      parseExtensionSettings({ unusedTabDays: 14, protectedSites: "x", groupSimilarTabs: "yes" }),
    ).toEqual({
      unusedTabDays: 14,
      protectedSites: [],
      groupSimilarTabs: false,
      viewMinutes: 1,
    });
    expect(parseExtensionSettings({ unusedTabDays: "7", protectedSites: ["a.example"] })).toEqual({
      unusedTabDays: 7,
      protectedSites: ["a.example"],
      groupSimilarTabs: false,
      viewMinutes: 1,
    });
  });

  it("無い・壊れているときは、はじめの値にする", () => {
    expect(parseExtensionSettings(undefined)).toEqual(DEFAULT_EXTENSION_SETTINGS);
    expect(parseExtensionSettings({ unusedTabDays: "7" })).toEqual(DEFAULT_EXTENSION_SETTINGS);
    expect(parseExtensionSettings({ unusedTabDays: 0 })).toEqual(DEFAULT_EXTENSION_SETTINGS);
  });
});

describe("externalRequestSchema（一般設定）", () => {
  it("設定を読む・変えるメッセージを受け付ける", () => {
    expect(externalRequestSchema.safeParse({ type: "get-settings" }).success).toBe(true);
    expect(
      externalRequestSchema.safeParse({ type: "update-settings", settings: { unusedTabDays: 3 } })
        .success,
    ).toBe(true);
  });

  it("グループにまとめる設定を変えるメッセージを受け付ける", () => {
    expect(
      externalRequestSchema.safeParse({
        type: "update-settings",
        settings: { groupSimilarTabs: true, viewMinutes: 1 },
      }).success,
    ).toBe(true);
  });

  it("守るサイトを変えるメッセージを受け付ける", () => {
    expect(
      externalRequestSchema.safeParse({
        type: "update-settings",
        settings: { protectedSites: ["mail.google.com"] },
      }).success,
    ).toBe(true);
  });

  it("おかしな値は受け付けない", () => {
    expect(
      externalRequestSchema.safeParse({
        type: "update-settings",
        settings: { protectedSites: Array.from({ length: 101 }, (_, i) => `s${i}.example`) },
      }).success,
    ).toBe(false);
    expect(
      externalRequestSchema.safeParse({ type: "update-settings", settings: { unusedTabDays: -1 } })
        .success,
    ).toBe(false);
  });
});
