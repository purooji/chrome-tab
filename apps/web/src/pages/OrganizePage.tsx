import { AppWindow, Clock, Copy, Layers } from "lucide-react";
import { CleanupCard } from "../components/organize/CleanupCard";
import { StatCard } from "../components/organize/StatCard";
import { duplicateTabs, similarTabs, unusedTabs } from "../mocks/organize";

export function OrganizePage() {
  return (
    <div className="flex flex-col gap-3.5">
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

      <CleanupCard
        tone="danger"
        icon={Copy}
        title="重複タブを削除"
        description="同じURLで開いているタブを閉じます。"
        badge="閉じる候補 3件"
        actionLabel="3件を閉じる"
        items={duplicateTabs}
        itemAction="exclude"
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
      />
    </div>
  );
}
