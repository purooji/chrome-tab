import { createClient } from "@supabase/supabase-js";
import { browser } from "wxt/browser";
import { WEB_FEATURES_ENABLED } from "./release";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// popupは閉じるたびにDOMが破棄されるため、localStorageではなくchrome.storage.localに
// セッションを保存する（background/popup/sidepanel等どこからでも同じセッションを読める）
const chromeStorageAdapter = {
  getItem: async (key: string) => {
    const result = await browser.storage.local.get(key);
    return (result[key] as string | undefined) ?? null;
  },
  setItem: async (key: string, value: string) => {
    await browser.storage.local.set({ [key]: value });
  },
  removeItem: async (key: string) => {
    await browser.storage.local.remove(key);
  },
};

// ローカルのタブ整理は、認証の設定がなくても利用できる。
// Webアプリと連携しない版（ストア向けの最初の版）では、Supabaseに一切つながない。
export const supabase =
  WEB_FEATURES_ENABLED && url && anonKey
    ? createClient(url, anonKey, {
        auth: {
          storage: chromeStorageAdapter,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
          flowType: "pkce",
        },
      })
    : undefined;

export function requireSupabase() {
  if (!supabase) {
    throw new Error(
      "VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY が設定されていません（.env を確認）",
    );
  }
  return supabase;
}
