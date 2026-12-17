import type { Session } from "@supabase/supabase-js";
import type { PresetSummary } from "@tab-tidy/shared";
import { ArrowUpRight, Clock, Copy, Search, Sparkles, Square } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { browser } from "wxt/browser";
import { signInWithGoogle, signOut } from "../../utils/auth";
import { findDuplicateTabs } from "../../utils/duplicate-tabs";
import { requestOpenPreset } from "../../utils/open-preset";
import { partitionPresetUrls } from "../../utils/preset-urls";
import { fetchPresets } from "../../utils/presets";
import { needsSimilarTabSort, sortSimilarTabs } from "../../utils/similar-tabs";
import { supabase } from "../../utils/supabase";

const actions = [
  { label: "整理する", detail: "似たタブをまとめる", icon: Sparkles, sortsSimilar: true },
  { label: "重複を削除", detail: "重複タブをまとめて閉じる", icon: Copy, closesDuplicates: true },
  { label: "未使用を削除", detail: "7日以上 5件", icon: Clock },
];

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [presets, setPresets] = useState<PresetSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [presetError, setPresetError] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [closingDuplicates, setClosingDuplicates] = useState(false);
  const [sortingTabs, setSortingTabs] = useState(false);
  // 今のウィンドウに並べ替えが必要な似たタブがあるか。無ければ「整理する」を押せなくする
  const [canSortTabs, setCanSortTabs] = useState(false);
  const [actionMessage, setActionMessage] = useState("");

  const refreshCanSortTabs = useCallback(async () => {
    try {
      const { id: windowId } = await browser.windows.getCurrent();
      const tabs = windowId === undefined ? [] : await browser.tabs.query({ windowId });
      setCanSortTabs(needsSimilarTabSort(tabs));
    } catch (error) {
      console.error(error);
      setCanSortTabs(false);
    }
  }, []);

  useEffect(() => {
    void refreshCanSortTabs();
  }, [refreshCanSortTabs]);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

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

  const handleLogin = () => {
    setAuthError(null);
    signInWithGoogle().catch((error: unknown) => {
      console.error(error);
      setAuthError("ログインに失敗しました。もう一度お試しください。");
    });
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

  async function sortTabs() {
    if (closingDuplicates || sortingTabs || !canSortTabs) return;

    setSortingTabs(true);
    setActionMessage("");
    try {
      const { id: windowId } = await browser.windows.getCurrent();
      if (windowId === undefined) {
        throw new Error("ウィンドウを取得できませんでした");
      }
      await sortSimilarTabs(browser, windowId);
    } catch (error) {
      console.error(error);
      setActionMessage("タブを並べ替えられませんでした。もう一度お試しください。");
    } finally {
      setSortingTabs(false);
      await refreshCanSortTabs();
    }
  }

  async function closeDuplicates() {
    if (closingDuplicates || sortingTabs) return;

    setClosingDuplicates(true);
    setActionMessage("重複タブを確認中…");
    try {
      const tabs = await browser.tabs.query({ currentWindow: true });
      const ids = findDuplicateTabs(tabs).flatMap(({ tabs }) =>
        tabs.filter((tab) => !tab.keep).map((tab) => tab.id),
      );

      if (ids.length === 0) {
        setActionMessage("閉じられる重複タブはありません。");
        return;
      }

      await browser.tabs.remove(ids);
      setActionMessage(`${ids.length}件の重複タブを閉じました。`);
    } catch {
      setActionMessage("重複タブの削除を完了できませんでした。");
    } finally {
      setClosingDuplicates(false);
      // タブが減ると並べ替えの要否も変わる
      await refreshCanSortTabs();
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
        {actions.map(({ label, detail, icon: Icon, closesDuplicates, sortsSimilar }) => (
          <button
            type="button"
            className={sortsSimilar && !canSortTabs ? "action action-idle" : "action"}
            key={label}
            disabled={
              !(closesDuplicates || sortsSimilar) ||
              closingDuplicates ||
              sortingTabs ||
              (sortsSimilar && !canSortTabs)
            }
            onClick={
              closesDuplicates
                ? () => void closeDuplicates()
                : sortsSimilar
                  ? () => void sortTabs()
                  : undefined
            }
          >
            <span className="label">
              <Icon size={15} aria-hidden="true" />
              {label}
            </span>
            <span className="detail">{detail}</span>
          </button>
        ))}
      </div>
      <p role="status" hidden={!actionMessage}>
        {actionMessage}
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
