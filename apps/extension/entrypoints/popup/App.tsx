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
import { findDuplicateTabs } from "../../utils/duplicate-tabs";
import { requestOpenPreset } from "../../utils/open-preset";
import { clampPage } from "../../utils/preset-pages";
import { fetchPresets } from "../../utils/presets";
import { reopenTabs, snapshotTabs } from "../../utils/reopen-tabs";
import { requestSignIn } from "../../utils/sign-in";
import { needsSimilarTabSort, sortSimilarTabs } from "../../utils/similar-tabs";
import { supabase } from "../../utils/supabase";
import { settingsPageUrl } from "../../utils/web-app-origins";
import AccountMenu from "./AccountMenu";
import DuplicateReviewDialog from "./DuplicateReviewDialog";
import PopupToast, { type PopupToastState } from "./PopupToast";
import PresetPager, { PageArrows } from "./PresetPager";

type Tab = Browser.tabs.Tab;

function duplicateCandidatesOf(tabs: readonly Tab[]) {
  return findDuplicateTabs(tabs).flatMap(({ tabs }) => tabs.filter((tab) => !tab.keep));
}

type DuplicateCandidate = ReturnType<typeof duplicateCandidatesOf>[number];

/** 今のウィンドウのタブの様子。整理のボタンの表示に使う */
type TabSummary = {
  canSort: boolean;
  duplicateCount: number;
  tabCount: number;
};

async function currentWindowTabs(): Promise<Tab[]> {
  const { id: windowId } = await browser.windows.getCurrent();
  return windowId === undefined ? [] : browser.tabs.query({ windowId });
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
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const [duplicateCandidates, setDuplicateCandidates] = useState<DuplicateCandidate[]>([]);
  const [selectedDuplicateIds, setSelectedDuplicateIds] = useState<Set<number>>(new Set());
  const [actionMessage, setActionMessage] = useState("");
  const [sortingTabs, setSortingTabs] = useState(false);
  const [toast, setToast] = useState<PopupToastState | null>(null);
  // 読み込むまでは「やることがない」扱いにしない（チェックが一瞬出てしまうため）
  const [summary, setSummary] = useState<TabSummary | null>(null);

  const refreshSummary = useCallback(async () => {
    try {
      const tabs = await currentWindowTabs();
      setSummary({
        canSort: needsSimilarTabSort(tabs),
        duplicateCount: duplicateCandidatesOf(tabs).length,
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
    if (checkingDuplicates || sortingTabs || !summary?.canSort) return;

    setSortingTabs(true);
    setActionMessage("");
    try {
      const { id: windowId } = await browser.windows.getCurrent();
      if (windowId === undefined) {
        throw new Error("ウィンドウを取得できませんでした");
      }
      await sortSimilarTabs(browser, windowId);
      setToast({ message: "似たタブを並べました" });
    } catch (error) {
      console.error(error);
      setActionMessage("タブを並べ替えられませんでした。もう一度お試しください。");
    } finally {
      setSortingTabs(false);
      await refreshSummary();
    }
  }

  async function reviewDuplicates() {
    if (checkingDuplicates || sortingTabs) return;

    setCheckingDuplicates(true);
    setActionMessage("重複タブを確認中…");
    try {
      const candidates = duplicateCandidatesOf(await currentWindowTabs());
      setDuplicateCandidates(candidates);
      setSelectedDuplicateIds(new Set(candidates.map(({ id }) => id)));
      setActionMessage(candidates.length ? "" : "閉じられる重複タブはありません。");
    } catch {
      setActionMessage("重複タブを確認できませんでした。");
    } finally {
      setCheckingDuplicates(false);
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

  async function closeDuplicates() {
    const selected = duplicateCandidates.filter(({ id }) => selectedDuplicateIds.has(id));
    if (checkingDuplicates || sortingTabs || selected.length === 0) return;

    setCheckingDuplicates(true);
    try {
      const tabs = await currentWindowTabs();
      const latest = duplicateCandidatesOf(tabs);
      const latestUrls = new Map(latest.map(({ id, url }) => [id, url]));
      const stillEligible = selected.filter(({ id, url }) => latestUrls.get(id) === url);
      if (stillEligible.length !== selected.length) {
        setDuplicateCandidates(latest);
        setSelectedDuplicateIds(new Set(stillEligible.map(({ id }) => id)));
        setActionMessage(
          latest.length
            ? "タブの状態が変わりました。閉じる候補をもう一度確認してください。"
            : "タブの状態が変わり、閉じられる重複タブはなくなりました。",
        );
        return;
      }

      const ids = stillEligible.map(({ id }) => id);
      // 「元に戻す」で開き直せるよう、閉じる前の位置を覚えておく
      const closed = snapshotTabs(
        tabs.filter((tab) => tab.id !== undefined && ids.includes(tab.id)),
      );
      await browser.tabs.remove(ids);
      setDuplicateCandidates([]);
      setActionMessage("");
      setToast({
        message: `${ids.length}件のタブを閉じました`,
        undo: () => void undoClose(closed),
      });
    } catch {
      setDuplicateCandidates([]);
      setActionMessage("重複タブの削除を完了できませんでした。候補を確認し直してください。");
    } finally {
      setCheckingDuplicates(false);
      // タブが減ると並べ替えの要否も変わる
      await refreshSummary();
    }
  }

  const busy = checkingDuplicates || sortingTabs;
  const duplicateCount = summary?.duplicateCount ?? 0;
  const openPresetsPage = openSettingsPage("presets");
  const openOrganizePage = openSettingsPage("organize/open");
  const currentPage = clampPage(page, presets.length);

  return (
    <main className="popup">
      <header className="popup-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            T
          </span>
          <span className="brand-name">tabloom</span>
        </div>
        {!loading && session ? (
          <AccountMenu
            email={session.user.email}
            onOpenSettings={openSettingsPage("presets")}
            onLogout={handleLogout}
          />
        ) : null}
      </header>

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
          done={summary !== null && duplicateCount === 0 && duplicateCandidates.length === 0}
          active={checkingDuplicates || duplicateCandidates.length > 0}
          disabled={busy || summary === null}
          onClick={() => void reviewDuplicates()}
        />
        {/* 中身は #51 で作る。それまでは押せない仮のボタン */}
        <ActionTile
          icon={Clock}
          label="未使用を削除"
          detail="7日以上 5件"
          done={false}
          active={false}
          disabled
        />
      </div>
      <p
        role="status"
        className="action-message"
        hidden={!actionMessage || duplicateCandidates.length > 0}
      >
        {actionMessage}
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
          message={actionMessage}
          onCancel={() => {
            setDuplicateCandidates([]);
            setActionMessage("");
          }}
          onConfirm={() => void closeDuplicates()}
        />
      )}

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

      {toast ? <PopupToast {...toast} onClose={() => setToast(null)} /> : null}
    </main>
  );
}
