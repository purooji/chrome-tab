import { Undo2 } from "lucide-react";
import { useState } from "react";
import { Toast, type ToastState } from "../components/common/Toast";
import { PageHeader } from "../components/layout/PageHeader";
import { CleanupPanel } from "../components/organize/CleanupPanel";
import { OpenTabsPanel } from "../components/organize/OpenTabsPanel";
import { ProtectedSitesCard } from "../components/organize/ProtectedSitesCard";
import { type OrganizeView, StatTabs } from "../components/organize/StatTabs";
import { organizeActions, useOrganizeState } from "../components/organize/store";
import {
  countTabs,
  daysSince,
  duplicateCloseCandidates,
  findDuplicateGroups,
  findUnusedTabs,
  formatLastViewed,
  isProtected,
} from "../components/organize/tabs";
import type { OpenTab } from "../components/organize/types";

type OrganizePageProps = {
  view: OrganizeView;
};

/**
 * タブの整理のページ。上の3つのカードで「開いているタブ／重複しているタブ／見ていないタブ」を切り替える。
 * タブは拡張機能から受け取った、このページを開いているウィンドウの本物のタブ。
 */
export function OrganizePage({ view }: OrganizePageProps) {
  const {
    status,
    tabs,
    unusedTabDays,
    loadedAt: now,
    protectedTabIds,
    protectedSites,
    undoTabs,
  } = useOrganizeState();
  const [toast, setToast] = useState<ToastState | null>(null);
  // 拡張機能に頼んでいる間は、ほかの操作を押せないようにする
  const [busy, setBusy] = useState(false);

  const rules = { tabIds: protectedTabIds, sites: protectedSites };
  const isTabProtected = (tab: OpenTab) => isProtected(tab, rules);
  const counts = countTabs(tabs, now, unusedTabDays, rules);

  /** 拡張機能への頼みごとを1つずつ行い、失敗したら通知を出す */
  const run = async (task: () => Promise<void>, failure: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await task();
    } catch (error) {
      console.error(error);
      setToast({ message: failure });
    } finally {
      setBusy(false);
    }
  };

  const undo = () =>
    run(async () => {
      const count = await organizeActions.undo();
      setToast({ message: `${count}件のタブを開き直しました` });
    }, "タブを開き直せませんでした");

  const handleClose = (ids: string[]) =>
    run(async () => {
      const { closed, skipped } = await organizeActions.closeTabs(ids);
      // 一覧を見たあとにページが変わったタブは、拡張機能が閉じずに残す（#88）
      const skippedNote = skipped ? `ページが変わった${skipped}件は閉じませんでした` : "";
      setToast(
        closed
          ? {
              message: `${closed}件のタブを閉じました${skippedNote ? `（${skippedNote}）` : ""}`,
              action: { label: "元に戻す", onClick: () => void undo() },
            }
          : { message: skippedNote || "閉じられるタブはありませんでした" },
      );
    }, "タブを閉じられませんでした");

  const handleSortSimilar = () =>
    run(async () => {
      await organizeActions.sortSimilarTabs();
      setToast({ message: "似たタブを、サイトごとに並べ替えました" });
    }, "タブを並べ替えられませんでした");

  const handleAddSite = (host: string) =>
    run(() => organizeActions.addProtectedSite(host), "守るサイトを保存できませんでした");

  const handleRemoveSite = (host: string) =>
    run(() => organizeActions.removeProtectedSite(host), "守るサイトを保存できませんでした");

  const handleOpen = (tab: OpenTab) =>
    run(() => organizeActions.openTab(tab.id), "タブを開けませんでした");

  // タブが変わったら（閉じた・開き直した・ほかで開いた）、チェックを最初の状態に戻す
  const tabIdsKey = tabs.map((tab) => tab.id).join(",");
  const duplicateGroups = findDuplicateGroups(tabs);
  const unusedTabs = findUnusedTabs(tabs, now, unusedTabDays);

  return (
    <>
      <PageHeader
        title="タブの整理"
        actions={
          <button
            type="button"
            onClick={() => void undo()}
            disabled={!undoTabs || busy}
            className="flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-bold text-ink hover:bg-canvas disabled:opacity-50"
          >
            <Undo2 size={16} aria-hidden="true" />
            直前の整理を元に戻す
          </button>
        }
      />

      <div className="mt-5 flex flex-col gap-5">
        {status === "unavailable" ? (
          <p
            role="alert"
            className="rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-ink"
          >
            拡張機能が見つかりません。Protab
            の拡張機能を入れてから、このページを開き直してください。
          </p>
        ) : null}
        {status === "error" ? (
          <p
            role="alert"
            className="rounded-xl border border-danger-line bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            タブを読み込めませんでした。ページを開き直してください。
          </p>
        ) : null}

        <StatTabs view={view} counts={counts} />

        {view === "open" ? (
          <>
            <OpenTabsPanel
              tabs={tabs}
              protectedTabIds={protectedTabIds}
              protectedSites={protectedSites}
              now={now}
              onToggleProtect={organizeActions.toggleProtectTab}
              onSortSimilar={() => void handleSortSimilar()}
              onOpen={(tab) => void handleOpen(tab)}
            />
            <ProtectedSitesCard
              sites={protectedSites}
              onAdd={(host) => void handleAddSite(host)}
              onRemove={(host) => void handleRemoveSite(host)}
            />
          </>
        ) : null}

        {view === "duplicates" ? (
          <CleanupPanel
            key={`duplicates-${tabIdsKey}`}
            title="同じページが2つ以上開いています"
            description="いちばん最近見たタブを残して、ほかを閉じます"
            groups={duplicateGroups.map((group) => ({
              key: group.key,
              title: group.title,
              tabs: group.tabs,
            }))}
            initialChecked={duplicateCloseCandidates(duplicateGroups).map((tab) => tab.id)}
            isProtected={isTabProtected}
            describe={(tab) => `${formatLastViewed(tab.lastViewedAt, now)}に表示`}
            emptyMessage="同じページを2つ以上開いているタブはありません"
            onClose={(ids) => void handleClose(ids)}
          />
        ) : null}

        {view === "unused" ? (
          <CleanupPanel
            key={`unused-${tabIdsKey}`}
            title={`${unusedTabDays}日以上見ていないタブ`}
            description="残したいタブはチェックを外してください"
            groups={[{ key: "unused", tabs: unusedTabs }]}
            initialChecked={unusedTabs.map((tab) => tab.id)}
            isProtected={isTabProtected}
            describe={(tab) => `${daysSince(tab.lastViewedAt, now)}日見ていない`}
            emptyMessage={`${unusedTabDays}日以上見ていないタブはありません`}
            onClose={(ids) => void handleClose(ids)}
          />
        ) : null}
      </div>

      {toast ? <Toast {...toast} onClose={() => setToast(null)} /> : null}
    </>
  );
}
