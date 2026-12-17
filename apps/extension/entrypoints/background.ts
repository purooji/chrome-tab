export default defineBackground(() => {
  // 以前のビルドで保存された、アイコンからサイドパネルを直接開く設定を解除する。
  void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch((error) => {
    console.error("ポップアップの起動設定に失敗しました。", error);
  });

  browser.runtime.onInstalled.addListener(() =>
    initializeStorage().catch((error: unknown) => {
      console.error("Tab Tidy の保存領域を初期化できませんでした。", error);
    }),
  );
});

async function initializeStorage() {
  const { presets } = await browser.storage.local.get("presets");

  if (presets === undefined) {
    await browser.storage.local.set({ presets: [] });
  }
}
