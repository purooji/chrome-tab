import { describe, expect, it } from "vitest";
import { normalizeUrl, toGroupKey } from "./url";

describe("normalizeUrl", () => {
  it.each([
    ["https://example.com/", "https://example.com"],
    ["http://EXAMPLE.com:80/docs/#install", "http://example.com/docs#install"],
    [
      "https://example.com/docs/?utm_source=mail&id=2#install",
      "https://example.com/docs?id=2#install",
    ],
    [
      "https://example.com/docs/?id=2&utm_medium=mail&name=a%20b",
      "https://example.com/docs?id=2&name=a%20b",
    ],
    ["https://example.com/?utm_source=x&id=1&utm_medium=y", "https://example.com?id=1"],
    ["https://example.com/search?q=a&page=2", "https://example.com/search?q=a&page=2"],
    ["chrome://extensions/", "chrome://extensions/"],
    ["chrome://", "chrome://"],
    ["not a url", "not a url"],
  ])("%s → %s", (input, expected) => {
    expect(normalizeUrl(input)).toBe(expected);
  });
});

describe("toGroupKey", () => {
  it.each([
    ["https://github.com/purooji/chrome-tab/pull/41", "github.com/purooji"],
    ["https://docs.google.com/document/d/abc/edit", "docs.google.com/document"],
    ["https://example.com/", "example.com"],
    ["https://example.com", "example.com"],
  ])("%s → %s", (input, expected) => {
    expect(toGroupKey(input)).toBe(expected);
  });

  it("URLとして解釈できなければ null", () => {
    expect(toGroupKey("not a url")).toBeNull();
  });
});
