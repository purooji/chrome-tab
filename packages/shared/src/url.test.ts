import { describe, expect, it } from "vitest";
import { isProtectedSite, isSamePage, normalizeUrl, siteOf, toGroupKey } from "./url";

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

describe("siteOf", () => {
  it("ドメインを取り出し、www. は取る", () => {
    expect(siteOf("https://www.github.com/a")).toBe("github.com");
    expect(siteOf("https://mail.google.com/mail/u/0")).toBe("mail.google.com");
    expect(siteOf("not a url")).toBeNull();
  });
});

describe("isProtectedSite", () => {
  it("ドメインが同じときだけ守る", () => {
    expect(isProtectedSite("https://mail.google.com/mail", ["mail.google.com"])).toBe(true);
    expect(isProtectedSite("https://www.mail.google.com/", ["mail.google.com"])).toBe(true);
    expect(isProtectedSite("https://google.com/", ["mail.google.com"])).toBe(false);
    expect(isProtectedSite("https://mail.google.com/", ["google.com"])).toBe(false);
  });
});

describe("isSamePage", () => {
  it("# から後ろの違いは同じページとみなす", () => {
    expect(isSamePage("https://a.example/doc#top", "https://a.example/doc#section")).toBe(true);
    expect(isSamePage("https://a.example/doc", "https://a.example/doc/#x")).toBe(true);
  });

  it("パスやクエリが違えば別のページ", () => {
    expect(isSamePage("https://a.example/doc", "https://a.example/other")).toBe(false);
    expect(isSamePage("https://a.example/doc?id=1", "https://a.example/doc?id=2")).toBe(false);
  });
});
