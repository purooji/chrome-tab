import type { Session } from "@supabase/supabase-js";
import { ArrowUpRight, Clock, Copy, Search, Sparkles, Square } from "lucide-react";
import { useEffect, useState } from "react";
import { browser } from "wxt/browser";
import { signInWithGoogle, signOut } from "../../utils/auth";
import { findDuplicateTabs } from "../../utils/duplicate-tabs";
import { fetchPresets, type PresetRow } from "../../utils/presets";
import { supabase } from "../../utils/supabase";

const actions = [
  { label: "整理する", detail: "似たタブをまとめる", icon: Sparkles },
  { label: "重複を削除", detail: "重複タブをまとめて閉じる", icon: Copy, closesDuplicates: true },
  { label: "未使用を削除", detail: "7日以上 5件", icon: Clock },
];

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [presets, setPresets] = useState<PresetRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [closingDuplicates, setClosingDuplicates] = useState(false);
  const [duplicateMessage, setDuplicateMessage] = useState("");

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === "INITIAL_SESSION") setLoading(false);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) {
      setPresets([]);
      return;
    }
    fetchPresets()
      .then(setPresets)
      .catch((error: unknown) => console.error(error));
  }, [session]);

  const handleLogin = () => {
    setAuthError(null);
    signInWithGoogle().catch((error: unknown) => {
      console.error(error);
      setAuthError("ログインに失敗しました。もう一度お試しください。");
    });
  };

  const handleLogout = () => {
    setAuthError(null);
    signOut().catch((error: unknown) => {
      console.error(error);
      setAuthError("ログアウトに失敗しました。もう一度お試しください。");
    });
  };

  async function closeDuplicates() {
    if (closingDuplicates) return;

    setClosingDuplicates(true);
    setDuplicateMessage("重複タブを確認中…");
    try {
      const tabs = await browser.tabs.query({ currentWindow: true });
      const ids = findDuplicateTabs(tabs).flatMap(({ tabs }) =>
        tabs.filter((tab) => !tab.keep).map((tab) => tab.id),
      );

      if (ids.length === 0) {
        setDuplicateMessage("閉じられる重複タブはありません。");
        return;
      }

      await browser.tabs.remove(ids);
      setDuplicateMessage(`${ids.length}件の重複タブを閉じました。`);
    } catch {
      setDuplicateMessage("重複タブの削除を完了できませんでした。");
    } finally {
      setClosingDuplicates(false);
    }
  }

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
        {actions.map(({ label, detail, icon: Icon, closesDuplicates }) => (
          <button
            type="button"
            className="action"
            key={label}
            disabled={!closesDuplicates || closingDuplicates}
            onClick={closesDuplicates ? () => void closeDuplicates() : undefined}
          >
            <span className="label">
              <Icon size={15} aria-hidden="true" />
              {label}
            </span>
            <span className="detail">{detail}</span>
          </button>
        ))}
      </div>
      <p role="status" hidden={!duplicateMessage}>
        {duplicateMessage}
      </p>

      <section aria-labelledby="presets-heading">
        <div className="section-heading">
          <h1 id="presets-heading">プリセット</h1>
          {loading ? null : session ? (
            <button type="button" className="edit-button" onClick={handleLogout}>
              ログアウト
            </button>
          ) : (
            <button type="button" className="edit-button" onClick={handleLogin}>
              ログイン
            </button>
          )}
        </div>
        {authError ? (
          <p role="alert" className="auth-error">
            {authError}
          </p>
        ) : null}
        <div className="presets">
          {presets.map(({ id, name, urls }) => (
            <button type="button" className="preset" key={id} disabled>
              <span className="label">
                <Square size={17} aria-hidden="true" />
                {name}
              </span>
              <span className="detail">{urls.length} tabs</span>
            </button>
          ))}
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
