import type { Session } from "@supabase/supabase-js";
import type { PresetSummary } from "@tab-tidy/shared";
import { ArrowUpRight, Clock, Copy, Search, Sparkles, Square } from "lucide-react";
import { useEffect, useState } from "react";
import { signOut } from "../../utils/auth";
import { requestOpenPreset } from "../../utils/open-preset";
import { partitionPresetUrls } from "../../utils/preset-urls";
import { fetchPresets } from "../../utils/presets";
import { requestSignIn } from "../../utils/sign-in";
import { supabase } from "../../utils/supabase";

const actions = [
  { label: "整理する", detail: "似たタブをまとめる", icon: Sparkles },
  { label: "重複を削除", detail: "重複 3件", icon: Copy },
  { label: "未使用を削除", detail: "7日以上 5件", icon: Clock },
];

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [presets, setPresets] = useState<PresetSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [presetError, setPresetError] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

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

  useEffect(() => {
    if (!session) {
      setPresets([]);
      return;
    }
    setPresetError(null);
    fetchPresets()
      .then(setPresets)
      .catch((error: unknown) => {
        console.error(error);
        setPresetError("プリセットを取得できませんでした。");
      });
  }, [session]);

  // 認証はBackgroundで行う。通常は認証ウィンドウへフォーカスが移った時点でポップアップが閉じ、
  // 次回表示時の getSession() でセッションが反映される。以下はポップアップが残っている場合の処理。
  const handleLogin = async () => {
    if (signingIn) {
      return;
    }
    setSigningIn(true);
    setAuthError(null);
    try {
      const result = await requestSignIn();
      if (result.ok) {
        // Background側のSupabaseクライアントが保存したセッションは onAuthStateChange で
        // 通知されないため、storageから読み直す
        const { data } = await supabase.auth.getSession();
        setSession(data.session);
      } else {
        setAuthError(result.error);
      }
    } catch (error) {
      console.error(error);
      setAuthError("ログインに失敗しました。もう一度お試しください。");
    } finally {
      setSigningIn(false);
    }
  };

  const handleOpenPreset = async ({ id, name, urls }: PresetSummary) => {
    if (openingId !== null) {
      return;
    }
    setOpeningId(id);
    setPresetError(null);
    try {
      const result = await requestOpenPreset({ name, urls });
      if (result.ok) {
        window.close();
        return;
      }
      setPresetError(result.error);
    } catch (error) {
      console.error(error);
      setPresetError("プリセットを開けませんでした。もう一度お試しください。");
    }
    setOpeningId(null);
  };

  const handleLogout = () => {
    setAuthError(null);
    signOut().catch((error: unknown) => {
      console.error(error);
      setAuthError("ログアウトに失敗しました。もう一度お試しください。");
    });
  };

  return (
    <main className="popup">
      <label className="search-box">
        <Search size={17} aria-hidden="true" />
        <input
          type="search"
          aria-label="タイトル・URLで検索"
          placeholder="タイトル・URLで検索"
          disabled
        />
      </label>

      <div className="actions">
        {actions.map(({ label, detail, icon: Icon }) => (
          <button type="button" className="action" key={label} disabled>
            <span className="label">
              <Icon size={15} aria-hidden="true" />
              {label}
            </span>
            <span className="detail">{detail}</span>
          </button>
        ))}
      </div>

      <section aria-labelledby="presets-heading">
        <div className="section-heading">
          <h1 id="presets-heading">プリセット</h1>
          {loading ? null : session ? (
            <button type="button" className="edit-button" onClick={handleLogout}>
              ログアウト
            </button>
          ) : (
            <button
              type="button"
              className="edit-button"
              onClick={handleLogin}
              disabled={signingIn}
              aria-busy={signingIn}
            >
              {signingIn ? "ログイン中…" : "ログイン"}
            </button>
          )}
        </div>
        {authError ? (
          <p role="alert" className="auth-error">
            {authError}
          </p>
        ) : null}
        {presetError ? (
          <p role="alert" className="auth-error">
            {presetError}
          </p>
        ) : null}
        <div className="presets">
          {presets.map((preset) => {
            const { openable, skipped } = partitionPresetUrls(preset.urls);
            return (
              <button
                type="button"
                className="preset"
                key={preset.id}
                disabled={openable.length === 0 || openingId !== null}
                aria-busy={openingId === preset.id}
                onClick={() => handleOpenPreset(preset)}
              >
                <span className="label">
                  <Square size={17} aria-hidden="true" />
                  {preset.name}
                </span>
                <span className="detail">
                  {presetDetail(openingId === preset.id, openable, skipped)}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <button type="button" className="open-tabs" disabled>
        <ArrowUpRight size={18} aria-hidden="true" />
        <span>開いているタブを詳しく見る</span>
        <span className="tab-count">12件</span>
      </button>
    </main>
  );
}

function presetDetail(opening: boolean, openable: string[], skipped: string[]): string {
  if (opening) {
    return "開いています…";
  }
  if (openable.length === 0) {
    return "開けるURLなし";
  }
  if (skipped.length > 0) {
    return `${openable.length} tabs（${skipped.length}件除外）`;
  }
  return `${openable.length} tabs`;
}
