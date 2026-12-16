import { Check } from "lucide-react";
import { CardHeader } from "./CardHeader";

type DoneCardProps = {
  title: string;
  description: string;
  actionLabel: string;
};

/** 整理が終わって、閉じる候補がなくなったカード */
export function DoneCard({ title, description, actionLabel }: DoneCardProps) {
  return (
    <section className="rounded-xl border border-line bg-white px-4 py-3.5">
      <CardHeader
        icon={Check}
        iconClass="bg-line text-muted"
        title={title}
        description={description}
      >
        <span className="rounded-full bg-line px-2.5 py-1 text-[11px] text-muted">
          閉じる候補はありません
        </span>
        <button type="button" disabled className="h-9 rounded-lg bg-line px-3.5 text-muted">
          {actionLabel}
        </button>
        <button
          type="button"
          disabled
          className="h-9 rounded-lg border border-line bg-canvas px-3.5 text-muted"
        >
          プレビューを確認
        </button>
      </CardHeader>
    </section>
  );
}
