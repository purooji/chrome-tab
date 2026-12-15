import { Ellipsis, Plus, SquareDot } from "lucide-react";
import { PresetTabRow } from "./PresetTabRow";
import type { PresetMock } from "./types";

/** プリセット1件分のカード。入力・メニュー・ボタンの動作は #5 でつなぐ */
export function PresetCard({ preset }: { preset: PresetMock }) {
  const nameInputId = `preset-name-${preset.id}`;

  return (
    <section className="rounded-2xl border border-line bg-white px-5 py-4">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand"
        >
          <SquareDot size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] leading-6 font-bold text-ink">{preset.name}</h2>
          <p className="text-xs text-muted">{preset.description}</p>
        </div>
        {preset.enabled ? (
          <span className="flex-1 rounded-full bg-brand-soft px-3 py-1 text-[11px] font-bold text-brand">
            有効
          </span>
        ) : null}
        <button
          type="button"
          aria-label={`${preset.name}のメニュー`}
          className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted"
        >
          <Ellipsis size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="mt-4">
        <label htmlFor={nameInputId} className="text-xs text-muted">
          プリセット名
        </label>
        <input
          id={nameInputId}
          type="text"
          readOnly
          defaultValue={preset.name}
          className="mt-1.5 h-10 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink"
        />
      </div>

      <div className="mt-4">
        <div className="flex items-baseline gap-3">
          <h3 className="text-sm font-bold text-ink">登録済みのタブ</h3>
          <span className="text-[11px] text-muted">ドラッグして並び替え</span>
        </div>
        <ul className="mt-2 flex flex-col gap-2">
          {preset.tabs.map((tab) => (
            <PresetTabRow key={tab.id} tab={tab} />
          ))}
        </ul>
      </div>

      <button
        type="button"
        className="mt-3 flex h-10 w-full items-center gap-2 rounded-lg border border-brand px-3 text-sm font-medium text-brand"
      >
        <Plus size={16} aria-hidden="true" />
        URLを追加
      </button>
    </section>
  );
}
