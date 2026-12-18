import { describe, expect, it } from "vitest";
import { MAX_FAVICON_URL_LENGTH, siteInitial, usableFaviconUrl } from "./favicon";

describe("usableFaviconUrl", () => {
  it("http / https と data:image のファビコンは使う", () => {
    expect(usableFaviconUrl("https://example.com/favicon.ico")).toBe(
      "https://example.com/favicon.ico",
    );
    expect(usableFaviconUrl("http://example.com/icon.png")).toBe("http://example.com/icon.png");
    expect(usableFaviconUrl("data:image/png;base64,AAAA")).toBe("data:image/png;base64,AAAA");
  });

  it("無いとき・読めない種類・長すぎるときは使わない", () => {
    expect(usableFaviconUrl(undefined)).toBeUndefined();
    expect(usableFaviconUrl("")).toBeUndefined();
    expect(usableFaviconUrl("chrome://theme/IDR_EXTENSIONS_FAVICON")).toBeUndefined();
    expect(usableFaviconUrl("javascript:alert(1)")).toBeUndefined();
    expect(usableFaviconUrl("data:text/html,<p>")).toBeUndefined();
    expect(
      usableFaviconUrl(`data:image/png;base64,${"A".repeat(MAX_FAVICON_URL_LENGTH)}`),
    ).toBeUndefined();
  });
});

describe("siteInitial", () => {
  it("サイトの頭文字を大文字で返し、www. は飛ばす", () => {
    expect(siteInitial("https://www.youtube.com/watch")).toBe("Y");
    expect(siteInitial("https://docs.google.com/")).toBe("D");
  });

  it("URLとして読めないときは ? を返す", () => {
    expect(siteInitial("not a url")).toBe("?");
    expect(siteInitial("about:blank")).toBe("?");
  });
});
