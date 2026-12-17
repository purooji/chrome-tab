import { defineConfig } from "wxt";
import { webAppOrigins } from "./utils/web-app-origins";

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  // .envをapps/extension単体ではなくリポジトリルートに集約するため（root相対のパスで指定、Node型は使わない）
  vite: () => ({
    envDir: "../..",
  }),
  manifest: ({ mode }) => {
    // Chromeウェブストアに出す版（`pnpm zip:store` = `wxt zip --mode store`）か
    const store = mode === "store";
    // Webアプリと連携する機能を入れるか。Webアプリを公開するまでストア向けの版では入れない
    // （utils/release.ts の WEB_FEATURES_ENABLED と揃える）
    const webFeatures = !store;
    return {
      name: "Protab",
      // ストア向けの版はプリセットを出さないので、説明にも書かない（ストアの審査で、説明と動きが
      // 違うと指摘されるため）
      description: webFeatures
        ? "よく使うタブをプリセットでまとめて開き、重複や見ていないタブを確認してから閉じられるタブ整理ツール"
        : "似たタブを並べ替え、重複や見ていないタブを確認してから閉じられるタブ整理ツール",
      // 開発用の固定公開鍵。読み込み元フォルダのパスに関わらず、全開発者で同じ拡張機能ID
      // （jddhkadomjaibjoehadkemlcjdignpoj）になるようにするためのもの。秘密鍵は無関係で
      // 署名目的ではないため、この公開鍵をコミットしても問題ない。
      // ストア向けの版には入れない（IDはストアが決めるため。key があるとアップロードできない）
      ...(store
        ? {}
        : {
            key: "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAuVZkOhsJbT4mnTguuFL3QEy5X2OT2pJRoxCIKcEKwML2noxpmi7CtrKPpWtf0VpnmPlixCn1ghMP3Y3RygEA9u8oweIECv9wWSk9xx2LWO2vJhvs4tBVA0UDofVb9dCTbKoDslMaoKAylte8az+u3xOf+r2GZlCmpZQHfckGSneK3X7VFptQbg2eehEUbs4L9J4N5ufnmPwbf3lIY54wC20fajwMYyrodtuAOE9IPI5ShMIJFnsIfH7xnee5vZhW/RWDxsILT7Hf8ElywXxVzqXAZEpyqgdM+NGDRQ5GGz9sgnio6/AajR616r6KvbgC6ZUlrJwAWY6NLGJsh0cVAwIDAQAB",
          }),
      // 使っていない権限を要求すると、ストアの審査で指摘されるため、版ごとに必要なものだけにする
      permissions: [
        "tabs",
        "storage",
        "alarms",
        "sidePanel",
        // tabGroups：プリセットを開いたときにグループ名を付ける（tabGroups.update）。
        //   並べ替え・閉じたタブを戻すときの tabs.group / tabs.ungroup には不要
        // identity：Googleログイン（launchWebAuthFlow）
        ...(webFeatures ? ["tabGroups", "identity"] : []),
      ],
      // Webアプリの設定ページが、利用ログから計算したおすすめプリセットを受け取るため。
      // 開発用の origin は開発ビルド（wxt / wxt --mode development）にだけ入れる（web-app-origins.ts）。
      // 宣言しないと他の拡張機能から自由にメッセージを送れるため、常に宣言して ids は空にする
      externally_connectable: externallyConnectable(webAppOrigins(mode === "development")),
    };
  },
});

function externallyConnectable(origins: readonly string[]) {
  return origins.length > 0
    ? { ids: [], matches: origins.map((origin) => `${origin}/*`) }
    : { ids: [] };
}
