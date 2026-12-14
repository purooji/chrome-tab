import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        setSession(data.session);
        setLoading(false);
        return;
      }
      // 初回アクセス時は匿名セッションを自動作成する
      const { data: anon, error } = await supabase.auth.signInAnonymously();
      if (error) {
        console.error(error);
      }
      setSession(anon.session ?? null);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  const handleGoogleLogin = async () => {
    // 匿名セッションをGoogleアカウントにリンクして本登録にアップグレードする
    const { error } = await supabase.auth.linkIdentity({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (error) {
      console.error(error);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setSession(null);
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-gray-500">読み込み中...</p>
      </main>
    );
  }

  const isAnonymous = session?.user?.is_anonymous ?? true;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
      <h1 className="text-2xl font-bold">Tab Tidy</h1>
      {isAnonymous ? (
        <>
          <p className="text-sm text-gray-500">まだログインしていません（匿名セッション）</p>
          <button
            type="button"
            onClick={handleGoogleLogin}
            className="rounded-md bg-black px-4 py-2 text-white"
          >
            Googleでログイン
          </button>
        </>
      ) : (
        <>
          <p className="text-sm text-gray-500">ログイン中：{session?.user?.email}</p>
          <button type="button" onClick={handleLogout} className="rounded-md border px-4 py-2">
            ログアウト
          </button>
        </>
      )}
    </main>
  );
}
