import { describe, expect, it } from "vitest";
import { isWebAppOrigin, settingsPageUrl, webAppOrigins } from "../utils/web-app-origins";

describe("webAppOrigins", () => {
  it("開発ビルドではローカルのWebアプリ（Viteの5173番）を許可する", () => {
    expect(webAppOrigins(true)).toEqual(["http://localhost:5173", "http://127.0.0.1:5173"]);
    expect(isWebAppOrigin("http://localhost:5173", true)).toBe(true);
  });

  it("本番ビルドでは開発用の origin を許可しない（ローカルの任意のViteアプリから読まれないように）", () => {
    expect(webAppOrigins(false)).not.toContain("http://localhost:5173");
    expect(isWebAppOrigin("http://localhost:5173", false)).toBe(false);
    expect(isWebAppOrigin("http://127.0.0.1:5173", false)).toBe(false);
  });

  it("origin が分からなければ許可しない", () => {
    expect(isWebAppOrigin(undefined, true)).toBe(false);
  });
});

describe("settingsPageUrl", () => {
  it("開発ビルドでは、ローカルのWebアプリのページを返す", () => {
    expect(settingsPageUrl("presets", true)).toBe("http://localhost:5173/#presets");
  });

  it("本番のWebアプリが無いあいだは null", () => {
    expect(settingsPageUrl("presets", false)).toBeNull();
  });
});
