import type { SupabaseClient } from "@supabase/supabase-js";
import { browser } from "wxt/browser";
import { z } from "zod";

// このファイルは supabase.ts を import しない（Backgroundから静的に読み込んでも
// 環境変数チェックが走らないようにするため。Supabaseクライアントは呼び出し側が渡す）。

export const signInMessageSchema = z.object({
  type: z.literal("sign-in"),
});

export type SignInMessage = z.infer<typeof signInMessageSchema>;

export type SignInResult =
  { ok: true } | { ok: false; reason: "cancelled" | "failed"; error: string };

// テストでモックできるよう、使うAPIだけを受け取る
export type SignInApi = {
  identity: Pick<typeof browser.identity, "getRedirectURL" | "launchWebAuthFlow">;
  auth: Pick<SupabaseClient["auth"], "signInWithOAuth" | "exchangeCodeForSession">;
};

export class SignInCancelledError extends Error {
  constructor() {
    super("Google認証がキャンセルされました");
    this.name = "SignInCancelledError";
  }
}

// ユーザーが認証ウィンドウを閉じたときに launchWebAuthFlow が返すエラー
// （Chromeでは "The user did not approve access."）
function isUserCancellation(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /did not approve|cancel/i.test(message);
}

// 拡張機能単体でGoogleログインを行う（Webサイト側のセッションとは独立）。
// Supabaseからの最終リダイレクト先は identity.getRedirectURL() が返す
// https://<拡張機能ID>.chromiumapp.org/ で、これをあらかじめ
// supabase/config.toml の additional_redirect_urls に登録しておく必要がある。
export async function signInWithGoogle(api: SignInApi): Promise<void> {
  const redirectTo = api.identity.getRedirectURL();

  const { data, error } = await api.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      skipBrowserRedirect: true,
    },
  });

  if (error || !data.url) {
    throw error ?? new Error("認証URLの取得に失敗しました");
  }

  let responseUrl: string | undefined;
  try {
    responseUrl = await api.identity.launchWebAuthFlow({
      url: data.url,
      interactive: true,
    });
  } catch (launchError) {
    if (isUserCancellation(launchError)) {
      throw new SignInCancelledError();
    }
    throw launchError;
  }

  if (!responseUrl) {
    throw new SignInCancelledError();
  }

  const code = new URL(responseUrl).searchParams.get("code");
  if (!code) {
    throw new Error("認証コードが取得できませんでした");
  }

  const { error: exchangeError } = await api.auth.exchangeCodeForSession(code);
  if (exchangeError) {
    throw exchangeError;
  }
}

// ポップアップから呼ぶ。実処理は（ポップアップが閉じても中断されない）Backgroundで行う。
export async function requestSignIn(): Promise<SignInResult> {
  const message: SignInMessage = { type: "sign-in" };
  const result = (await browser.runtime.sendMessage(message)) as SignInResult | undefined;
  return (
    result ?? {
      ok: false,
      reason: "failed",
      error: "拡張機能のバックグラウンドから応答がありませんでした",
    }
  );
}
