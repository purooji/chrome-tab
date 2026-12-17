import { browser } from "wxt/browser";
import { handleExternalMessage } from "../utils/external-messages";
import {
  type OpenPresetResult,
  openPresetInNewWindow,
  openPresetMessageSchema,
} from "../utils/open-preset";
import { registerUsageLog } from "../utils/usage-log";
import { createUsageLogDb } from "../utils/usage-log/db";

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

  browser.runtime.onMessage.addListener((message: unknown) => {
    if (!isOpenPresetRequest(message)) {
      return undefined;
    }
    return handleOpenPreset(message);
  });

  registerUsageLog(browser);

  // Webアプリの設定ページから、おすすめプリセットの取得・非表示を受け付ける
  const usageLogDb = createUsageLogDb();
  browser.runtime.onMessageExternal.addListener((message: unknown, sender) =>
    handleExternalMessage(message, sender, usageLogDb),
  );
});

async function initializeStorage() {
  const { presets } = await browser.storage.local.get("presets");

  if (presets === undefined) {
    await browser.storage.local.set({ presets: [] });
  }
}

function isOpenPresetRequest(message: unknown): boolean {
  return (
    typeof message === "object" &&
    message !== null &&
    (message as { type?: unknown }).type === "open-preset"
  );
}

// ポップアップはウィンドウのフォーカスが移ると閉じて処理が中断されるため、
// タブを開いてグループ化するまでをBackgroundで行い、応答を返してからフォーカスを移す。
export async function handleOpenPreset(message: unknown): Promise<OpenPresetResult> {
  const parsed = openPresetMessageSchema.safeParse(message);
  if (!parsed.success) {
    return { ok: false, error: "プリセットの形式が不正です" };
  }

  try {
    const { windowId } = await openPresetInNewWindow(browser, parsed.data);

    // 応答（return）を先に返すため、フォーカス移動は待たずに別チェーンで実行する
    void Promise.resolve().then(() =>
      browser.windows.update(windowId, { focused: true }).catch((error: unknown) => {
        console.error("新しいウィンドウにフォーカスできませんでした。", error);
      }),
    );

    return { ok: true };
  } catch (error) {
    console.error("プリセットを開けませんでした。", error);
    return {
      ok: false,
      error: "プリセットを開けませんでした。もう一度お試しください。",
    };
  }
}
