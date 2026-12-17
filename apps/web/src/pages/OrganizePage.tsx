import { AppWindow, Clock, Copy, Layers } from "lucide-react";
import { useState } from "react";
import { CleanupCard } from "../components/organize/CleanupCard";
import { DoneBanner } from "../components/organize/DoneBanner";
import { DoneCard } from "../components/organize/DoneCard";
import { GroupedTabsCard } from "../components/organize/GroupedTabsCard";
import { StatCard } from "../components/organize/StatCard";
import { duplicateTabs, similarTabs, tabGroups, unusedTabs } from "../mocks/organize";

export function OrganizePage() {
  // 見た目を確認するための仮の切り替え。どの実行ボタンでも「実行後」になる（#6, #7 で見直す）
  const [done, setDone] = useState(false);
  const run = () => setDone(true);

  return (
    <div className="flex flex-col gap-3.5">
      {done && (
        <DoneBanner message="4件をまとめました・3件を閉じました" onUndo={() => setDone(false)} />
      )}
      <div className="grid grid-cols-3 gap-3">
        <StatCard
          tone="brand"
          icon={AppWindow}
          count={12}
          label="開いているタブ"
          note="すべてのウィンドウ"
        />
        <StatCard tone="danger" icon={Copy} count={3} label="重複候補" note="同じURLがあります" />
        <StatCard
          tone="warning"
          icon={Clock}
          count={7}
          label="長期間未使用"
          note="7日以上アクセスなし"
        />
      </div>

      {done ? (
        <>
          <DoneCard
            title="重複タブを削除"
            description="同じURLで開いているタブを閉じます。"
            actionLabel="3件を閉じる"
          />
          <DoneCard
            title="触っていないタブを削除"
            description="設定した日数以上使っていないタブを閉じます。"
            actionLabel="5件を閉じる"
          />
          <GroupedTabsCard groups={tabGroups} />
        </>
      ) : (
        <>
          <CleanupCard
            tone="danger"
            icon={Copy}
            title="重複タブを削除"
            description="同じURLで開いているタブを閉じます。"
            badge="閉じる候補 3件"
            actionLabel="3件を閉じる"
            items={duplicateTabs}
            itemAction="exclude"
            onAction={run}
          />
          <CleanupCard
            tone="warning"
            icon={Clock}
            title="触っていないタブを削除"
            description="設定した日数以上使っていないタブを閉じます。"
            badge="7日以上・5件"
            actionLabel="5件を閉じる"
            items={unusedTabs}
            itemAction="exclude"
            onAction={run}
          />
          <CleanupCard
            tone="brand"
            icon={Layers}
            title="似たタブをまとめる"
            description="同じドメインのタブをグループにして並べます。"
            badge="まとめる候補 4件"
            actionLabel="4件をまとめる"
            items={similarTabs}
            itemAction="add"
            onAction={run}
          />
        </>
      )}
    </div>
  );
}
