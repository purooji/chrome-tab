export default defineBackground(() => {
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
