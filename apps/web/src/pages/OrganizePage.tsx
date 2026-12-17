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
  UNUSED_DAYS,
} from "../components/organize/tabs";
import type { OpenTab } from "../components/organize/types";

type OrganizePageProps = {
  view: OrganizeView;
};

/**
 * タブの整理のページ。上の3つのカードで「開いているタブ／重複しているタブ／見ていないタブ」を切り替える。
 * 今は仮のタブ（mocks/organize.ts）で動く。
 */
export function OrganizePage({ view }: OrganizePageProps) {
  const { tabs, protectedTabIds, protectedSites, undoTabs } = useOrganizeState();
  const [toast, setToast] = useState<ToastState | null>(null);
  // 「○日見ていない」などを数える基準の時刻。ページを開いたときの時刻で固定する
  const [now] = useState(() => Date.now());

  const rules = { tabIds: protectedTabIds, sites: protectedSites };
  const isTabProtected = (tab: OpenTab) => isProtected(tab, rules);
  const counts = countTabs(tabs, now);

  const undo = () => {
    organizeActions.undo();
    setToast({ message: "直前の整理を元に戻しました" });
  };

  const handleClose = (ids: string[]) => {
    organizeActions.closeTabs(ids);
    setToast({
      message: `${ids.length}件のタブを閉じました`,
      action: { label: "元に戻す", onClick: undo },
    });
  };

  const handleSortSimilar = () => {
    organizeActions.sortSimilarTabs();
    setToast({
      message: `${tabs.length}件のタブを、サイトごとに並べ替えました`,
      action: { label: "元に戻す", onClick: undo },
    });
  };

  const duplicateGroups = findDuplicateGroups(tabs);
  const unusedTabs = findUnusedTabs(tabs, now);

  return (
    <>
      <PageHeader
        title="タブの整理"
        actions={
          <button
            type="button"
            onClick={undo}
            disabled={!undoTabs}
            className="flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-bold text-ink hover:bg-canvas disabled:opacity-50"
          >
            <Undo2 size={16} aria-hidden="true" />
            直前の整理を元に戻す
          </button>
        }
      />

      <div className="mt-5 flex flex-col gap-5">
        <StatTabs view={view} counts={counts} />

        {view === "open" ? (
          <>
            <OpenTabsPanel
              tabs={tabs}
              protectedTabIds={protectedTabIds}
              protectedSites={protectedSites}
              now={now}
              onToggleProtect={organizeActions.toggleProtectTab}
              onSortSimilar={handleSortSimilar}
              // 今は仮のタブなので通知だけ出す。本物のタブとつなぐときに、そのタブへ切り替える
              onOpen={(tab) => setToast({ message: `「${tab.title}」を開きました` })}
            />
            <ProtectedSitesCard
              sites={protectedSites}
              onAdd={organizeActions.addProtectedSite}
              onRemove={organizeActions.removeProtectedSite}
            />
          </>
        ) : null}

        {view === "duplicates" ? (
          <CleanupPanel
            // 閉じたり元に戻したりしてタブが変わったら、チェックを最初の状態に戻す
            key={`duplicates-${tabs.length}`}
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
            onClose={handleClose}
          />
        ) : null}

        {view === "unused" ? (
          <CleanupPanel
            key={`unused-${tabs.length}`}
            title={`${UNUSED_DAYS}日以上見ていないタブ`}
            description="残したいタブはチェックを外してください"
            groups={[{ key: "unused", tabs: unusedTabs }]}
            initialChecked={unusedTabs.map((tab) => tab.id)}
            isProtected={isTabProtected}
            describe={(tab) => `${daysSince(tab.lastViewedAt, now)}日見ていない`}
            emptyMessage={`${UNUSED_DAYS}日以上見ていないタブはありません`}
            onClose={handleClose}
          />
        ) : null}
      </div>

      {toast ? <Toast {...toast} onClose={() => setToast(null)} /> : null}
    </>
  );
}
