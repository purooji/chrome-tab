import { describe, expect, it } from "vitest";
import { getPageFromHash } from "./useCurrentPage";

describe("getPageFromHash", () => {
  it("URLに対応するページを返す", () => {
    expect(getPageFromHash("#presets")).toBe("presets");
    expect(getPageFromHash("#presets/order")).toBe("presets/order");
    expect(getPageFromHash("#organize/open")).toBe("organize/open");
    expect(getPageFromHash("#organize/duplicates")).toBe("organize/duplicates");
    expect(getPageFromHash("#organize/unused")).toBe("organize/unused");
    expect(getPageFromHash("#settings")).toBe("settings");
    expect(getPageFromHash("#help")).toBe("help");
  });

  it("以前の #organize は「開いているタブ」として開く", () => {
    expect(getPageFromHash("#organize")).toBe("organize/open");
  });

  it("空や不明な値のときはプリセットを返す", () => {
    expect(getPageFromHash("")).toBe("presets");
    expect(getPageFromHash("#unknown")).toBe("presets");
    expect(getPageFromHash("#organize/unknown")).toBe("presets");
  });
});
