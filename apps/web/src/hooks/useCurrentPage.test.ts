import { describe, expect, it } from "vitest";
import { getPageFromHash } from "./useCurrentPage";

describe("getPageFromHash", () => {
  it("URLに対応するページを返す", () => {
    expect(getPageFromHash("#presets")).toBe("presets");
    expect(getPageFromHash("#organize")).toBe("organize");
  });

  it("空や不明な値のときはプリセットを返す", () => {
    expect(getPageFromHash("")).toBe("presets");
    expect(getPageFromHash("#unknown")).toBe("presets");
  });
});
