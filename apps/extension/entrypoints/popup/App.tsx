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
import { DEFAULT_UNUSED_TAB_DAYS, findUnusedTabs } from "../../utils/unused-tabs";
import DuplicateReviewDialog from "./DuplicateReviewDialog";

type ReviewKind = "duplicates" | "unused";

const actions = [
  { label: "整理する", detail: "似たタブをまとめる", icon: Sparkles, sortsSimilar: true },
  { label: "重複を削除", detail: "閉じる候補を確認する", icon: Copy, review: "duplicates" },
  { label: "未使用を削除", detail: "", icon: Clock, review: "unused" },
] as const satisfies readonly {
  label: string;
  detail: string;
  icon: unknown;
  sortsSimilar?: true;
  review?: ReviewKind;
}[];

async function currentWindowTabs() {
  return browser.tabs.query({ currentWindow: true });
}

/** 閉じる候補の種類ごとの、候補の集め方と表示用の名前 */
const reviews: Record<
  ReviewKind,
  {
    noun: string;
    load: () => Promise<{ id: number; url: string; title: string }[]>;
  }
> = {
  duplicates: {
    noun: "重複タブ",
    load: async () =>
      findDuplicateTabs(await currentWindowTabs()).flatMap(({ tabs }) =>
        tabs.filter((tab) => !tab.keep),
      ),
  },
  unused: {
    noun: "未使用のタブ",
    load: async () => findUnusedTabs(await currentWindowTabs(), Date.now()),
  },
};

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [presets, setPresets] = useState<PresetSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [presetError, setPresetError] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  // 閉じる候補を集めている・閉じている最中か
  const [checkingTabs, setCheckingTabs] = useState(false);
  // 確認ダイアログに出している候補の種類と、その候補
  const [reviewKind, setReviewKind] = useState<ReviewKind>("duplicates");
  const [candidates, setCandidates] = useState<{ id: number; url: string; title: string }[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [actionMessage, setActionMessage] = useState("");
  const [sortingTabs, setSortingTabs] = useState(false);
  // 今のウィンドウに並べ替えが必要な似たタブがあるか。無ければ「整理する」を押せなくする
  const [canSortTabs, setCanSortTabs] = useState(false);
  // 今のウィンドウの未使用のタブの数。0件なら「未使用を削除」を押せなくする
  const [unusedCount, setUnusedCount] = useState(0);

  /** タブが変わったあとに、ボタンを押せるかどうかを判定し直す */
  const refreshTabStatus = useCallback(async () => {
    try {
      const { id: windowId } = await browser.windows.getCurrent();
      const tabs = windowId === undefined ? [] : await browser.tabs.query({ windowId });
      setCanSortTabs(needsSimilarTabSort(tabs));
      setUnusedCount(findUnusedTabs(tabs, Date.now()).length);
    } catch (error) {
      console.error(error);
      setCanSortTabs(false);
      setUnusedCount(0);
    }
  }, []);

  useEffect(() => {
    void refreshTabStatus();
  }, [refreshTabStatus]);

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
    if (checkingTabs || sortingTabs || !canSortTabs) return;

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
      await refreshTabStatus();
    }
  }

  /** 閉じる候補を集めて、確認ダイアログに出す */
  async function reviewTabs(kind: ReviewKind) {
    if (checkingTabs || sortingTabs) return;
    const { noun, load } = reviews[kind];

    setCheckingTabs(true);
    setReviewKind(kind);
    setActionMessage(`${noun}を確認中…`);
    try {
      const found = await load();
      setCandidates(found);
      setSelectedIds(new Set(found.map(({ id }) => id)));
      setActionMessage(found.length ? "" : `閉じられる${noun}はありません。`);
    } catch {
      setActionMessage(`${noun}を確認できませんでした。`);
    } finally {
      setCheckingTabs(false);
    }
  }

  /** 選んだ候補を閉じる。閉じる直前に候補を集め直し、状態が変わっていたら閉じずに選び直してもらう */
  async function closeSelectedTabs() {
    const selected = candidates.filter(({ id }) => selectedIds.has(id));
    if (checkingTabs || sortingTabs || selected.length === 0) return;
    const { noun, load } = reviews[reviewKind];

    setCheckingTabs(true);
    try {
      const latest = await load();
      const latestUrls = new Map(latest.map(({ id, url }) => [id, url]));
      const stillEligible = selected.filter(({ id, url }) => latestUrls.get(id) === url);
      if (stillEligible.length !== selected.length) {
        setCandidates(latest);
        setSelectedIds(new Set(stillEligible.map(({ id }) => id)));
        setActionMessage(
          latest.length
            ? "タブの状態が変わりました。閉じる候補をもう一度確認してください。"
            : `タブの状態が変わり、閉じられる${noun}はなくなりました。`,
        );
        return;
      }

      const ids = stillEligible.map(({ id }) => id);
      await browser.tabs.remove(ids);
      setCandidates([]);
      setActionMessage(`${ids.length}件の${noun}を閉じました。`);
    } catch {
      setCandidates([]);
      setActionMessage(`${noun}の削除を完了できませんでした。候補を確認し直してください。`);
    } finally {
      setCheckingTabs(false);
      // タブが減ると、並べ替えの要否や未使用のタブの数も変わる
      await refreshTabStatus();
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
        {actions.map((action) => {
          const { label, icon: Icon } = action;
          const review = "review" in action ? action.review : undefined;
          const sortsSimilar = "sortsSimilar" in action;
          // 押しても何も起きない状態（並べ替える似たタブ・未使用のタブが無い）は灰色にする
          const idle = (sortsSimilar && !canSortTabs) || (review === "unused" && unusedCount === 0);
          const detail =
            review === "unused"
              ? `${DEFAULT_UNUSED_TAB_DAYS}日以上 ${unusedCount}件`
              : action.detail;
          return (
            <button
              type="button"
              className={idle ? "action action-idle" : "action"}
              key={label}
              disabled={!(review || sortsSimilar) || checkingTabs || sortingTabs || idle}
              onClick={
                review
                  ? () => void reviewTabs(review)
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
          );
        })}
      </div>
      <p role="status" hidden={!actionMessage || candidates.length > 0}>
        {actionMessage}
      </p>

      {candidates.length > 0 && (
        <DuplicateReviewDialog
          candidates={candidates}
          selectedIds={selectedIds}
          onToggle={(id, checked) => {
            setSelectedIds((previous) => {
              const next = new Set(previous);
              if (checked) next.add(id);
              else next.delete(id);
              return next;
            });
          }}
          busy={checkingTabs}
          message={actionMessage}
          onCancel={() => {
            setCandidates([]);
            setActionMessage("");
          }}
          onConfirm={() => void closeSelectedTabs()}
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
