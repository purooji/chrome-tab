import { describe, expect, it } from "vitest";
import { partitionPresetUrls } from "../utils/preset-urls";

describe("partitionPresetUrls", () => {
  it("http/https のURLだけを開ける側に振り分ける", () => {
    expect(
      partitionPresetUrls([
        "https://a.example",
        "chrome://settings",
        "http://b.example",
        "javascript:alert(1)",
      ]),
    ).toEqual({
      openable: ["https://a.example", "http://b.example"],
      skipped: ["chrome://settings", "javascript:alert(1)"],
    });
  });

  it("空配列なら両方とも空", () => {
    expect(partitionPresetUrls([])).toEqual({ openable: [], skipped: [] });
  });
});
