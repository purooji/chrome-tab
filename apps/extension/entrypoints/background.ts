export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => {
    // ツールバーの拡張機能アイコンから重複タブのサイドパネルを開く。
    void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((error) => {
      console.error("サイドパネルの起動設定に失敗しました。", error);
    });
  });
});
