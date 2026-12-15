import { fileURLToPath } from "node:url";
import { defineConfig } from "wxt";

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  // .envをapps/extension単体ではなくリポジトリルートに集約するため
  vite: () => ({
    envDir: fileURLToPath(new URL("../..", import.meta.url)),
  }),
  manifest: {
    name: "Tab Tidy",
    description: "Tame tab overload: presets, duplicate detection, and tidy grouping.",
    // 開発用の固定公開鍵。読み込み元フォルダのパスに関わらず、全開発者で同じ拡張機能ID
    // （jddhkadomjaibjoehadkemlcjdignpoj）になるようにするためのもの。秘密鍵は無関係で
    // 署名目的ではないため、この公開鍵をコミットしても問題ない。
    key: "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAuVZkOhsJbT4mnTguuFL3QEy5X2OT2pJRoxCIKcEKwML2noxpmi7CtrKPpWtf0VpnmPlixCn1ghMP3Y3RygEA9u8oweIECv9wWSk9xx2LWO2vJhvs4tBVA0UDofVb9dCTbKoDslMaoKAylte8az+u3xOf+r2GZlCmpZQHfckGSneK3X7VFptQbg2eehEUbs4L9J4N5ufnmPwbf3lIY54wC20fajwMYyrodtuAOE9IPI5ShMIJFnsIfH7xnee5vZhW/RWDxsILT7Hf8ElywXxVzqXAZEpyqgdM+NGDRQ5GGz9sgnio6/AajR616r6KvbgC6ZUlrJwAWY6NLGJsh0cVAwIDAQAB",
    permissions: [
      "tabs",
      "tabGroups",
      "storage",
      "alarms",
      "notifications",
      "sidePanel",
      "identity",
    ],
  },
});
