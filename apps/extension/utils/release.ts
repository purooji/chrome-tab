/**
 * Webアプリと連携する機能（ログイン・プリセット・Webの設定ページ）をポップアップに出すか。
 *
 * Chromeウェブストアに出す最初の版（`pnpm zip:store` = `wxt zip --mode store`）では、
 * Webアプリがまだ公開されていないため隠し、拡張機能の中だけで完結する機能（整理する・
 * 重複を削除・未使用を削除・サイドパネル）だけを出す。開発用のビルド・テストでは常に出す。
 *
 * Webアプリを公開したら、ここと wxt.config.ts の `webFeatures` を true にして、
 * PRODUCTION_WEB_APP_ORIGINS に本番の origin を入れた版を出す（docs/release.md）。
 */
export const WEB_FEATURES_ENABLED = import.meta.env.MODE !== "store";
