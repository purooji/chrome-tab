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

  it("本番ビルドでは、公開したWebアプリだけを許可する", () => {
    expect(webAppOrigins(false)).toEqual(["https://chrome-tab-psi.vercel.app"]);
    expect(isWebAppOrigin("https://chrome-tab-psi.vercel.app", false)).toBe(true);
    // 開発ビルドは公開したWebアプリを許可しない（手元の拡張機能と本番のWebが混ざらないように）
    expect(isWebAppOrigin("https://chrome-tab-psi.vercel.app", true)).toBe(false);
    // http や、似た名前のサイトは許可しない
    expect(isWebAppOrigin("http://chrome-tab-psi.vercel.app", false)).toBe(false);
    expect(isWebAppOrigin("https://chrome-tab-psi.vercel.app.example.com", false)).toBe(false);
  });

  it("origin が分からなければ許可しない", () => {
    expect(isWebAppOrigin(undefined, true)).toBe(false);
  });
});

describe("settingsPageUrl", () => {
  it("開発ビルドでは、ローカルのWebアプリのページを返す", () => {
    expect(settingsPageUrl("presets", true)).toBe("http://localhost:5173/#presets");
  });

  it("本番ビルドでは、公開したWebアプリのページを返す", () => {
    expect(settingsPageUrl("presets", false)).toBe("https://chrome-tab-psi.vercel.app/#presets");
  });
});
