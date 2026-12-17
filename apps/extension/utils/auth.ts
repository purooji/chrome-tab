import { browser } from "wxt/browser";
import { requireSupabase } from "./supabase";

// 拡張機能単体でGoogleログインを行う（Webサイト側のセッションとは独立）。
// Supabaseからの最終リダイレクト先は browser.identity.getRedirectURL() が返す
// https://<拡張機能ID>.chromiumapp.org/ で、これをあらかじめ
// supabase/config.toml の additional_redirect_urls に登録しておく必要がある。
export async function signInWithGoogle() {
  const supabase = requireSupabase();
  const redirectTo = browser.identity.getRedirectURL();

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      skipBrowserRedirect: true,
    },
  });

  if (error || !data.url) {
    throw error ?? new Error("認証URLの取得に失敗しました");
  }

  const responseUrl = await browser.identity.launchWebAuthFlow({
    url: data.url,
    interactive: true,
  });

  if (!responseUrl) {
    throw new Error("Google認証がキャンセルされました");
  }

  const code = new URL(responseUrl).searchParams.get("code");
  if (!code) {
    throw new Error("認証コードが取得できませんでした");
  }

  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) {
    throw exchangeError;
  }
}

export async function signOut() {
  await requireSupabase().auth.signOut();
}
