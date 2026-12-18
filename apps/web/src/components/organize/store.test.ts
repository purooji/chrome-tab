import { describe, expect, it } from "vitest";
import { toOpenTab } from "./store";

describe("toOpenTab", () => {
  const base = { id: 3, title: "例", url: "https://example.com/", pinned: false };

  it("使えるファビコンを持たせる（#102）", () => {
    expect(toOpenTab({ ...base, favIconUrl: "https://example.com/favicon.ico" }, 0)).toMatchObject({
      id: "3",
      favIconUrl: "https://example.com/favicon.ico",
    });
  });

  it("ファビコンが無い・読めない種類なら持たせない（頭文字を出す）", () => {
    expect(toOpenTab(base, 0).favIconUrl).toBeUndefined();
    expect(toOpenTab({ ...base, favIconUrl: "javascript:alert(1)" }, 0).favIconUrl).toBeUndefined();
  });
});
