import { browser } from "wxt/browser";
import { handleExternalMessage } from "../utils/external-messages";
import {
  type OpenPresetResult,
  openPresetInNewWindow,
  openPresetMessageSchema,
} from "../utils/open-preset";
import {
  type SignInApi,
  SignInCancelledError,
  type SignInResult,
  signInMessageSchema,
  signInWithGoogle,
} from "../utils/sign-in";
import { registerUsageLog } from "../utils/usage-log";
import { createUsageLogDb } from "../utils/usage-log/db";
import { registerViewTracker } from "../utils/view-tracker";

export default defineBackground(() => {
  // 以前のビルドで保存された、アイコンからサイドパネルを直接開く設定を解除する。
  void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch((error) => {
    console.error("ポップアップの起動設定に失敗しました。", error);
  });

  browser.runtime.onInstalled.addListener(() =>
    initializeStorage().catch((error: unknown) => {
      console.error("Protab の保存領域を初期化できませんでした。", error);
    }),
  );

  browser.runtime.onMessage.addListener((message: unknown) => {
    switch (messageType(message)) {
      case "open-preset":
        return handleOpenPreset(message);
      case "sign-in":
        return handleSignIn(message);
      default:
        return undefined;
    }
  });

  registerUsageLog(browser);
  // 一般設定の時間以上表示したタブだけを「見た」にするため、表示しているタブを測る（#94）
  registerViewTracker(browser);

  // Webアプリの設定ページから、おすすめプリセット・一般設定・タブの整理の頼みごとを受け付ける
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

function messageType(message: unknown): unknown {
  return typeof message === "object" && message !== null
    ? (message as { type?: unknown }).type
    : undefined;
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

// Supabaseクライアントはログイン時まで読み込まない。環境変数が無い場合は
// requireSupabase() が投げ、runSignIn で failed として返る
async function defaultSignInApi(): Promise<SignInApi> {
  const { requireSupabase } = await import("../utils/supabase");
  return { identity: browser.identity, auth: requireSupabase().auth };
}

// ログインボタンの連打やポップアップの開き直しで認証ウィンドウが複数開かないよう、進行中の処理を共有する
let pendingSignIn: Promise<SignInResult> | null = null;

// ポップアップは認証ウィンドウへフォーカスが移ると閉じて処理が中断されるため、
// launchWebAuthFlow からセッション保存（storage.local）までをBackgroundで行う。
export async function handleSignIn(
  message: unknown,
  loadApi: () => Promise<SignInApi> = defaultSignInApi,
): Promise<SignInResult> {
  if (!signInMessageSchema.safeParse(message).success) {
    return { ok: false, reason: "failed", error: "リクエストの形式が不正です" };
  }

  if (!pendingSignIn) {
    pendingSignIn = runSignIn(loadApi).finally(() => {
      pendingSignIn = null;
    });
  }
  return pendingSignIn;
}

async function runSignIn(loadApi: () => Promise<SignInApi>): Promise<SignInResult> {
  try {
    await signInWithGoogle(await loadApi());
    return { ok: true };
  } catch (error) {
    if (error instanceof SignInCancelledError) {
      return { ok: false, reason: "cancelled", error: "ログインがキャンセルされました。" };
    }
    console.error("ログインに失敗しました。", error);
    return {
      ok: false,
      reason: "failed",
      error: "ログインに失敗しました。もう一度お試しください。",
    };
  }
}
