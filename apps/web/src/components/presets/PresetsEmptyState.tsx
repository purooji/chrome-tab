import { FolderPlus, Plus } from "lucide-react";
import type { ReactNode } from "react";

type PresetsEmptyStateProps = {
  onCreate: () => void;
  /** おすすめプリセット（拡張機能が無いときなどは何も出ない） */
  suggestions: ReactNode;
};

/** プリセットがまだ1件も無いときの案内 */
export function PresetsEmptyState({ onCreate, suggestions }: PresetsEmptyStateProps) {
  return (
    <section className="flex flex-col gap-7 rounded-2xl border border-line bg-white px-7 py-10">
      <div className="flex flex-col items-center gap-3 text-center">
        <span
          aria-hidden="true"
          className="flex size-14 items-center justify-center rounded-2xl bg-brand-soft text-brand"
        >
          <FolderPlus size={24} />
        </span>
        <h2 className="text-lg font-bold text-ink">まだプリセットがありません</h2>
        <p className="text-sm leading-6 text-muted">
          いつも一緒に開くページをまとめておくと、
          <br />
          ポップアップからワンクリックで全部開けます。
        </p>
        <button
          type="button"
          onClick={onCreate}
          className="mt-2 flex h-11 items-center gap-2 rounded-lg bg-brand px-6 text-[15px] font-bold text-white hover:bg-brand-dark"
        >
          <Plus size={18} aria-hidden="true" />
          プリセットを作る
        </button>
      </div>
      {suggestions}
    </section>
  );
}
