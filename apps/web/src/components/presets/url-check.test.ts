import { describe, expect, it } from "vitest";
import { checkNewUrl } from "./url-check";

describe("checkNewUrl", () => {
  it("http/https のURLは追加できる", () => {
    expect(checkNewUrl("https://github.com/", [])).toBeNull();
  });

  it("URLでないものや http/https 以外は追加できない", () => {
    expect(checkNewUrl("github.com", [])).not.toBeNull();
    expect(checkNewUrl("chrome://settings", [])).not.toBeNull();
  });

  it("すでに入っているURLは追加できない", () => {
    expect(checkNewUrl("https://github.com/", ["https://github.com/"])).toBe(
      "このURLはもう入っています",
    );
  });
});
