import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { accountOf } from "./lib/account";
import { supabase } from "./lib/supabase";
import { SettingsScreen } from "./SettingsScreen";

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  const handleGoogleLogin = async () => {
    setAuthError(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (error) {
      console.error(error);
      setAuthError("ログインに失敗しました。もう一度お試しください。");
    }
  };

  // 別のアカウントに切り替える（#101）。この画面だけログアウトしてから、
  // Googleのアカウント選択画面を必ず出してログインし直す。
  // scope: "local" にして、拡張機能など、ほかの場所のログインは残す
  const handleSwitchAccount = async () => {
    setAuthError(null);
    const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
    if (signOutError) {
      console.error(signOutError);
      setAuthError("アカウントを切り替えられませんでした。もう一度お試しください。");
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin, queryParams: { prompt: "select_account" } },
    });
    if (error) {
      console.error(error);
      setSession(null);
      setAuthError("ログインに失敗しました。もう一度お試しください。");
    }
  };

  const handleLogout = async () => {
    setAuthError(null);
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error(error);
      setAuthError("ログアウトに失敗しました。もう一度お試しください。");
      return;
    }
    setSession(null);
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-gray-500">読み込み中...</p>
      </main>
    );
  }

  if (session) {
    return (
      <SettingsScreen
        errorMessage={authError}
        account={accountOf(session.user)}
        onSwitchAccount={handleSwitchAccount}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
      <div className="mb-2 flex items-center gap-3">
        <img src="/logo-128.png" alt="" width={40} height={40} className="size-10" />
        <span className="text-3xl font-bold text-ink">Protab</span>
      </div>
      {authError ? (
        <p role="alert" className="text-sm text-red-600">
          {authError}
        </p>
      ) : null}
      <button
        type="button"
        onClick={handleGoogleLogin}
        className="rounded-md bg-black px-4 py-2 text-white"
      >
        Googleでログイン
      </button>
    </main>
  );
}
