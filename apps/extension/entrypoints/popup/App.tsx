import type { Session } from "@supabase/supabase-js";
import type { PresetSummary } from "@tab-tidy/shared";
import {
  ArrowUpRight,
  CircleCheck,
  Clock,
  Copy,
  LogIn,
  type LucideIcon,
  Pencil,
  Search,
  Sparkles,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { type Browser, browser } from "wxt/browser";
import { signOut } from "../../utils/auth";
import { needsSimilarTabOrganize, organizeSimilarTabs } from "../../utils/group-similar-tabs";
import { requestOpenPreset } from "../../utils/open-preset";
import { clampPage } from "../../utils/preset-pages";
import { fetchPresets } from "../../utils/presets";
import { WEB_FEATURES_ENABLED } from "../../utils/release";
import { reopenTabs, snapshotTabs } from "../../utils/reopen-tabs";
import { loadSettings } from "../../utils/settings-store";
import { requestSignIn } from "../../utils/sign-in";
import { supabase } from "../../utils/supabase";
import {
  closeReviewedTabs,
  findReviewCandidates,
  REVIEW_NOUNS,
  type ReviewKind,
  selectReviewCandidates,
  type TabReview,
} from "../../utils/tab-review";
import { viewAwareTabsApi } from "../../utils/view-time";
import { settingsPageUrl } from "../../utils/web-app-origins";
import AccountMenu from "./AccountMenu";
import DuplicateReviewDialog from "./DuplicateReviewDialog";
import PopupToast, { type PopupToastState } from "./PopupToast";
import PresetPager, { PageArrows } from "./PresetPager";

type Tab = Browser.tabs.Tab;

/** 今のウィンドウのタブの様子。整理のボタンの表示に使う */
type TabSummary = {
  canSort: boolean;
  duplicateCount: number;
  unusedCount: number;
  /** 一般設定の「見ていないタブ」とみなす日数 */
  unusedDays: number;
  tabCount: number;
};

/** 一般設定の「『見た』とみなす表示時間」。押したときに読み直す */
const loadViewMinutes = async () => (await loadSettings()).viewMinutes;

/**
 * タブを探す・閉じるAPI。lastAccessed は、一般設定の時間以上表示したときの時刻に置き換わる（#94）。
 * 「未使用を削除」の候補・件数・閉じる直前の確かめ直しで同じ時刻を使う
 */
const reviewTabsApi = viewAwareTabsApi(browser, loadViewMinutes);

async function currentWindowTabs(): Promise<Tab[]> {
  const { id: windowId } = await browser.windows.getCurrent();
  return windowId === undefined ? [] : reviewTabsApi.tabs.query({ windowId });
}

/** 「設定ページを開く」などで、Webの設定ページを新しいタブで開いてポップアップを閉じる */
function openSettingsPage(hash: string): (() => void) | null {
  const url = settingsPageUrl(hash);
  if (!url) return null;
  return () => {
    void browser.tabs.create({ url }).then(() => window.close());
  };
}

type ActionTileProps = {
  icon: LucideIcon;
  label: string;
  detail: string;
  /** やることがない（チェックのアイコン・点線の枠で出す） */
  done: boolean;
  /** 押している・処理中（緑で出す） */
  active: boolean;
  disabled: boolean;
  onClick?: () => void;
};

function ActionTile({
  icon: Icon,
  label,
  detail,
  done,
  active,
  disabled,
  onClick,
}: ActionTileProps) {
  const className = ["action", done ? "action-done" : "", active ? "action-active" : ""]
    .filter(Boolean)
    .join(" ");
  const ShownIcon = done ? CircleCheck : Icon;
  return (
    <button
      type="button"
      className={className}
      disabled={disabled || done}
      aria-pressed={onClick ? active : undefined}
      onClick={onClick}
    >
      <span className="label">
        <ShownIcon size={15} aria-hidden="true" />
        {label}
      </span>
      <span className="detail">{detail}</span>
    </button>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [presets, setPresets] = useState<PresetSummary[]>([]);
  const [page, setPage] = useState(0);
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
  const [toast, setToast] = useState<PopupToastState | null>(null);
  // 読み込むまでは「やることがない」扱いにしない（チェックが一瞬出てしまうため）
  const [summary, setSummary] = useState<TabSummary | null>(null);

  const refreshSummary = useCallback(async () => {
    try {
      const [tabs, { unusedTabDays, protectedSites, groupSimilarTabs }] = await Promise.all([
        currentWindowTabs(),
        loadSettings(),
      ]);
      const now = Date.now();
      // 数は「重複を削除」「未使用を削除」で出す候補と同じ数え方にする（いつも守るサイトは数えない）
      const count = (kind: ReviewKind) =>
        selectReviewCandidates(tabs, kind, now, unusedTabDays, protectedSites).length;
      setSummary({
        canSort: needsSimilarTabOrganize(tabs, groupSimilarTabs),
        duplicateCount: count("duplicates"),
        unusedCount: count("unused"),
        unusedDays: unusedTabDays,
        tabCount: tabs.length,
      });
    } catch (error) {
      console.error(error);
      setSummary(null);
    }
  }, []);

  useEffect(() => {
    void refreshSummary();
  }, [refreshSummary]);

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
    if (checkingTabs || sortingTabs || !summary?.canSort) return;

    setSortingTabs(true);
    setActionMessage("");
    try {
      const { id: windowId } = await browser.windows.getCurrent();
      if (windowId === undefined) {
        throw new Error("ウィンドウを取得できませんでした");
      }
      // 一般設定で変えたばかりかもしれないので、押したときに読み直す
      const { groupSimilarTabs } = await loadSettings();
      const groups = await organizeSimilarTabs(browser, windowId, groupSimilarTabs);
      setToast({
        message: groups ? "似たタブを並べて、サイトごとにまとめました" : "似たタブを並べました",
      });
    } catch (error) {
      console.error(error);
      setActionMessage("タブを並べ替えられませんでした。もう一度お試しください。");
    } finally {
      setSortingTabs(false);
      await refreshSummary();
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
      // 一般設定で変えたばかりかもしれないので、日数・守るサイトは押したときに読み直す
      const { unusedTabDays, protectedSites } = await loadSettings();
      const candidates = await findReviewCandidates(
        reviewTabsApi,
        kind,
        now,
        unusedTabDays,
        protectedSites,
      );
      setReviewedAt(now);
      setReview(
        candidates.length ? { kind, candidates, unusedDays: unusedTabDays, protectedSites } : null,
      );
      setSelectedIds(new Set(candidates.map(({ id }) => id)));
      setActionMessage(candidates.length ? "" : `閉じられる${noun}はありません。`);
    } catch {
      setActionMessage(`${noun}を確認できませんでした。`);
    } finally {
      setCheckingTabs(false);
      await refreshSummary();
    }
  }

  async function undoClose(closed: ReturnType<typeof snapshotTabs>) {
    try {
      await reopenTabs(browser, closed);
      setToast({ message: `${closed.length}件のタブを開き直しました` });
    } catch (error) {
      console.error(error);
      setActionMessage("タブを開き直せませんでした。");
    } finally {
      await refreshSummary();
    }
  }

  /** 選んだ候補を閉じる。状態が変わっていたら閉じずに選び直してもらう */
  async function closeSelectedTabs() {
    if (!review || checkingTabs || sortingTabs || selectedIds.size === 0) return;
    const noun = REVIEW_NOUNS[review.kind];

    setCheckingTabs(true);
    try {
      // 「元に戻す」で開き直せるよう、閉じる前の位置を覚えておく
      const before = await currentWindowTabs();
      const closed = snapshotTabs(
        before.filter((tab) => tab.id !== undefined && selectedIds.has(tab.id)),
      );
      const result = await closeReviewedTabs(reviewTabsApi, review, selectedIds, Date.now());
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
      setActionMessage("");
      setToast({
        message: `${result.count}件のタブを閉じました`,
        undo: () => void undoClose(closed),
      });
    } catch {
      setReview(null);
      setActionMessage(`${noun}の削除を完了できませんでした。候補を確認し直してください。`);
    } finally {
      setCheckingTabs(false);
      // タブが減ると、並べ替えの要否や重複・未使用のタブの数も変わる
      await refreshSummary();
    }
  }

  const busy = checkingTabs || sortingTabs;
  const duplicateCount = summary?.duplicateCount ?? 0;
  const unusedCount = summary?.unusedCount ?? 0;
  const openPresetsPage = openSettingsPage("presets");
  const openOrganizePage = openSettingsPage("organize/open");
  const currentPage = clampPage(page, presets.length);

  return (
    <main className="popup">
      <header className="popup-header">
        <div className="brand">
          <img className="brand-mark" src="/icon/48.png" alt="" width={30} height={30} />
          <span className="brand-name">Protab</span>
        </div>
        {!loading && session ? (
          <AccountMenu
            email={session.user.email}
            onOpenSettings={openSettingsPage("presets")}
            onLogout={handleLogout}
          />
        ) : null}
      </header>

      {/* 検索はまだ仮置き（押せない）なので、ストア向けの版では出さない */}
      {WEB_FEATURES_ENABLED ? (
        <label className="search-box">
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            aria-label="タイトル・URLで検索"
            placeholder="タイトル・URLで検索"
            disabled
          />
        </label>
      ) : null}

      <div className="actions">
        <ActionTile
          icon={Sparkles}
          label="整理する"
          detail={summary && !summary.canSort ? "並べ替え済み" : "似たタブを並べる"}
          done={summary !== null && !summary.canSort && !sortingTabs}
          active={sortingTabs}
          disabled={busy || summary === null}
          onClick={() => void sortTabs()}
        />
        <ActionTile
          icon={Copy}
          label="重複を削除"
          detail={
            summary === null
              ? "確認しています"
              : duplicateCount
                ? `重複 ${duplicateCount}件`
                : "重複なし"
          }
          done={summary !== null && duplicateCount === 0 && review?.kind !== "duplicates"}
          active={review?.kind === "duplicates"}
          disabled={busy || summary === null}
          onClick={() => void reviewTabs("duplicates")}
        />
        <ActionTile
          icon={Clock}
          label="未使用を削除"
          detail={
            summary === null
              ? "確認しています"
              : unusedCount
                ? `${summary.unusedDays}日以上 ${unusedCount}件`
                : "未使用なし"
          }
          done={summary !== null && unusedCount === 0 && review?.kind !== "unused"}
          active={review?.kind === "unused"}
          disabled={busy || summary === null}
          onClick={() => void reviewTabs("unused")}
        />
      </div>
      <p role="status" className="action-message" hidden={!actionMessage || review !== null}>
        {actionMessage}
      </p>

      {review && (
        <DuplicateReviewDialog
          kind={review.kind}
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

      {/* プリセットとログイン・Webの設定ページは、Webアプリを公開するまで出さない（utils/release.ts） */}
      {WEB_FEATURES_ENABLED ? (
        <>
          <section aria-labelledby="presets-heading">
            <div className="section-heading">
              <h1 id="presets-heading">プリセット</h1>
              {session ? (
                <div className="section-tools">
                  <PageArrows page={currentPage} total={presets.length} onPageChange={setPage} />
                  {openPresetsPage ? (
                    <button type="button" className="edit-button" onClick={openPresetsPage}>
                      <Pencil size={15} aria-hidden="true" />
                      追加・編集
                    </button>
                  ) : null}
                </div>
              ) : null}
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
            {loading ? null : session ? (
              presets.length > 0 ? (
                <PresetPager
                  presets={presets}
                  page={currentPage}
                  onPageChange={setPage}
                  openingId={openingId}
                  onOpen={(preset) => void handleOpenPreset(preset)}
                />
              ) : (
                <p className="presets-empty">
                  プリセットはまだありません。「追加・編集」から作れます。
                </p>
              )
            ) : (
              <button
                type="button"
                className="login-button"
                onClick={() => void handleLogin()}
                disabled={signingIn}
                aria-busy={signingIn}
              >
                <LogIn size={18} aria-hidden="true" />
                {signingIn ? "ログイン中…" : "Googleでログイン"}
              </button>
            )}
          </section>

          <button
            type="button"
            className="open-tabs"
            disabled={!openOrganizePage}
            onClick={openOrganizePage ?? undefined}
          >
            <ArrowUpRight size={18} aria-hidden="true" />
            <span className="open-tabs-label">開いているタブを詳しく見る</span>
            <span className="tab-count">{summary ? `${summary.tabCount}件` : "…"}</span>
          </button>
        </>
      ) : null}

      {toast ? <PopupToast {...toast} onClose={() => setToast(null)} /> : null}
    </main>
  );
}
