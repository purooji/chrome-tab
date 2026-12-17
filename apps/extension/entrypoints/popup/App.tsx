import type { Session } from "@supabase/supabase-js";
import type { PresetSummary } from "@tab-tidy/shared";
import { ArrowUpRight, Clock, Copy, Search, Sparkles, Square } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { browser } from "wxt/browser";
import { signOut } from "../../utils/auth";
import { requestOpenPreset } from "../../utils/open-preset";
import { partitionPresetUrls } from "../../utils/preset-urls";
import { fetchPresets } from "../../utils/presets";
import { requestSignIn } from "../../utils/sign-in";
import { needsSimilarTabSort, sortSimilarTabs } from "../../utils/similar-tabs";
import { supabase } from "../../utils/supabase";
import {
  closeReviewedTabs,
  findReviewCandidates,
  REVIEW_NOUNS,
  type ReviewKind,
  type TabReview,
} from "../../utils/tab-review";
import { DEFAULT_UNUSED_TAB_DAYS, findUnusedTabs } from "../../utils/unused-tabs";
import DuplicateReviewDialog from "./DuplicateReviewDialog";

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

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [presets, setPresets] = useState<PresetSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [presetError, setPresetError] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  // 閉じる候補を集めている・閉じている最中か
  const [checkingTabs, setCheckingTabs] = useState(false);
  // 確認ダイアログに出している候補（種類と候補を一緒に持つ）。null なら出していない
  const [review, setReview] = useState<TabReview | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  // 候補を集めた時刻。ダイアログの「〇日前に表示」の基準にする
  const [reviewedAt, setReviewedAt] = useState(0);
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
        if (supabase) {
          const { data } = await supabase.auth.getSession();
          setSession(data.session);
        }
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
    const noun = REVIEW_NOUNS[kind];

    setCheckingTabs(true);
    setActionMessage(`${noun}を確認中…`);
    try {
      const now = Date.now();
      const candidates = await findReviewCandidates(browser, kind, now);
      setReviewedAt(now);
      setReview(candidates.length ? { kind, candidates } : null);
      setSelectedIds(new Set(candidates.map(({ id }) => id)));
      setActionMessage(candidates.length ? "" : `閉じられる${noun}はありません。`);
    } catch {
      setActionMessage(`${noun}を確認できませんでした。`);
    } finally {
      setCheckingTabs(false);
    }
  }

  /** 選んだ候補を閉じる。状態が変わっていたら閉じずに選び直してもらう */
  async function closeSelectedTabs() {
    if (!review || checkingTabs || sortingTabs || selectedIds.size === 0) return;
    const noun = REVIEW_NOUNS[review.kind];

    setCheckingTabs(true);
    try {
      const result = await closeReviewedTabs(browser, review, selectedIds, Date.now());
      if (result.status === "changed") {
        const { candidates } = result.review;
        setReview(candidates.length ? result.review : null);
        setSelectedIds(result.selectedIds);
        setActionMessage(
          candidates.length
            ? "タブの状態が変わりました。閉じる候補をもう一度確認してください。"
            : `タブの状態が変わり、閉じられる${noun}はなくなりました。`,
        );
        return;
      }
      setReview(null);
      setActionMessage(`${result.count}件の${noun}を閉じました。`);
    } catch {
      setReview(null);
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
      <p role="status" hidden={!actionMessage || review !== null}>
        {actionMessage}
      </p>

      {review && (
        <DuplicateReviewDialog
          candidates={review.candidates}
          now={reviewedAt}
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
            setReview(null);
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
