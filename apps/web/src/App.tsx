import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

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

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
      {authError ? (
        <p role="alert" className="text-sm text-red-600">
          {authError}
        </p>
      ) : null}
      {session ? (
        <>
          <p className="text-sm text-gray-500">ログイン中：{session.user.email}</p>
          <button type="button" onClick={handleLogout} className="rounded-md border px-4 py-2">
            ログアウト
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={handleGoogleLogin}
          className="rounded-md bg-black px-4 py-2 text-white"
        >
          Googleでログイン
        </button>
      )}
    </main>
  );
}
