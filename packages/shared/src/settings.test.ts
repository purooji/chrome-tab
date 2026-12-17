import { describe, expect, it } from "vitest";
import { externalRequestSchema } from "./preset-suggestion";
import { DEFAULT_EXTENSION_SETTINGS, parseExtensionSettings } from "./settings";

describe("parseExtensionSettings", () => {
  it("保存された値を読む", () => {
    expect(parseExtensionSettings({ unusedTabDays: 14 })).toEqual({ unusedTabDays: 14 });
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

  it("おかしな値は受け付けない", () => {
    expect(
      externalRequestSchema.safeParse({ type: "update-settings", settings: { unusedTabDays: -1 } })
        .success,
    ).toBe(false);
  });
});
