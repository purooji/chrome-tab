import type { Session } from "@supabase/supabase-js";
import type { PresetSummary } from "@tab-tidy/shared";
import { ArrowUpRight, Clock, Copy, Search, Sparkles, Square } from "lucide-react";
import { useEffect, useState } from "react";
import { browser } from "wxt/browser";
import { signInWithGoogle, signOut } from "../../utils/auth";
import { findDuplicateTabs } from "../../utils/duplicate-tabs";
import { requestOpenPreset } from "../../utils/open-preset";
import { partitionPresetUrls } from "../../utils/preset-urls";
import { fetchPresets } from "../../utils/presets";
import { supabase } from "../../utils/supabase";
import DuplicateReviewDialog from "./DuplicateReviewDialog";

const actions = [
  { label: "整理する", detail: "似たタブをまとめる", icon: Sparkles },
  { label: "重複を削除", detail: "閉じる候補を確認する", icon: Copy, closesDuplicates: true },
  { label: "未使用を削除", detail: "7日以上 5件", icon: Clock },
];

async function loadDuplicateCandidates() {
  const tabs = await browser.tabs.query({ currentWindow: true });
  return findDuplicateTabs(tabs).flatMap(({ tabs }) => tabs.filter((tab) => !tab.keep));
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [presets, setPresets] = useState<PresetSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [presetError, setPresetError] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const [duplicateCandidates, setDuplicateCandidates] = useState<
    Awaited<ReturnType<typeof loadDuplicateCandidates>>
  >([]);
  const [selectedDuplicateIds, setSelectedDuplicateIds] = useState<Set<number>>(new Set());
  const [duplicateMessage, setDuplicateMessage] = useState("");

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

  async function reviewDuplicates() {
    if (checkingDuplicates) return;

    setCheckingDuplicates(true);
    setDuplicateMessage("重複タブを確認中…");
    try {
      const candidates = await loadDuplicateCandidates();
      setDuplicateCandidates(candidates);
      setSelectedDuplicateIds(new Set(candidates.map(({ id }) => id)));
      setDuplicateMessage(candidates.length ? "" : "閉じられる重複タブはありません。");
    } catch {
      setDuplicateMessage("重複タブを確認できませんでした。");
    } finally {
      setCheckingDuplicates(false);
    }
  }

  async function closeDuplicates() {
    const selected = duplicateCandidates.filter(({ id }) => selectedDuplicateIds.has(id));
    if (checkingDuplicates || selected.length === 0) return;

    setCheckingDuplicates(true);
    try {
      const latest = await loadDuplicateCandidates();
      const latestUrls = new Map(latest.map(({ id, url }) => [id, url]));
      const stillEligible = selected.filter(({ id, url }) => latestUrls.get(id) === url);
      if (stillEligible.length !== selected.length) {
        setDuplicateCandidates(latest);
        setSelectedDuplicateIds(new Set(stillEligible.map(({ id }) => id)));
        setDuplicateMessage(
          latest.length
            ? "タブの状態が変わりました。閉じる候補をもう一度確認してください。"
            : "タブの状態が変わり、閉じられる重複タブはなくなりました。",
        );
        return;
      }

      const ids = stillEligible.map(({ id }) => id);
      await browser.tabs.remove(ids);
      setDuplicateCandidates([]);
      setDuplicateMessage(`${ids.length}件の重複タブを閉じました。`);
    } catch {
      setDuplicateCandidates([]);
      setDuplicateMessage("重複タブの削除を完了できませんでした。候補を確認し直してください。");
    } finally {
      setCheckingDuplicates(false);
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
            disabled={!closesDuplicates || checkingDuplicates}
            onClick={closesDuplicates ? () => void reviewDuplicates() : undefined}
          >
            <span className="label">
              <Icon size={15} aria-hidden="true" />
              {label}
            </span>
            <span className="detail">{detail}</span>
          </button>
        ))}
      </div>
      <p role="status" hidden={!duplicateMessage || duplicateCandidates.length > 0}>
        {duplicateMessage}
      </p>

      {duplicateCandidates.length > 0 && (
        <DuplicateReviewDialog
          candidates={duplicateCandidates}
          selectedIds={selectedDuplicateIds}
          onToggle={(id, checked) => {
            setSelectedDuplicateIds((previous) => {
              const next = new Set(previous);
              if (checked) next.add(id);
              else next.delete(id);
              return next;
            });
          }}
          busy={checkingDuplicates}
          message={duplicateMessage}
          onCancel={() => {
            setDuplicateCandidates([]);
            setDuplicateMessage("");
          }}
          onConfirm={() => void closeDuplicates()}
        />
      )}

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
