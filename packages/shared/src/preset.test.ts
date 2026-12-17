import { describe, expect, it } from "vitest";
import { isAllowedTabUrl, presetInputSchema, presetSummarySchema } from "./preset";

describe("isAllowedTabUrl", () => {
  it.each(["https://example.com", "http://localhost:3000/path?q=1"])("%s を許可する", (url) => {
    expect(isAllowedTabUrl(url)).toBe(true);
  });

  it.each([
    "javascript:alert(1)",
    "chrome://settings",
    "file:///etc/passwd",
    "data:text/html,hi",
    "not a url",
    "",
  ])("%s を拒否する", (url) => {
    expect(isAllowedTabUrl(url)).toBe(false);
  });
});

describe("presetSummarySchema", () => {
  it("id・name・urls を持つ行を受け付ける", () => {
    const row = { id: "1", name: "仕事", urls: ["https://example.com"] };
    expect(presetSummarySchema.parse(row)).toEqual(row);
  });

  it("不正なURL文字列が混ざっていても行としては受け付ける", () => {
    const row = { id: "1", name: "仕事", urls: ["chrome://settings"] };
    expect(presetSummarySchema.safeParse(row).success).toBe(true);
  });

  it.each([
    { id: "1", name: "仕事", urls: "https://example.com" },
    { id: "1", name: "仕事", urls: [1] },
    { id: "1", urls: [] },
    null,
  ])("不正な行 %j を拒否する", (row) => {
    expect(presetSummarySchema.safeParse(row).success).toBe(false);
  });
});

describe("presetInputSchema", () => {
  it("http/https 以外のURLを拒否する", () => {
    expect(presetInputSchema.safeParse({ name: "a", urls: ["javascript:alert(1)"] }).success).toBe(
      false,
    );
  });

  it("URLが空なら拒否する", () => {
    expect(presetInputSchema.safeParse({ name: "a", urls: [] }).success).toBe(false);
  });

  it("正しい入力を受け付ける", () => {
    expect(presetInputSchema.safeParse({ name: "a", urls: ["https://a.example"] }).success).toBe(
      true,
    );
  });
});
