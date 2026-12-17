import { defineConfig } from "vitest/config";
import { WxtVitest } from "wxt/testing/vitest-plugin";

export default defineConfig({
  plugins: [WxtVitest()],
  test: {
    // 利用ログ（Dexie）が使うIndexedDBをNode上で再現する
    setupFiles: ["fake-indexeddb/auto"],
  },
});
