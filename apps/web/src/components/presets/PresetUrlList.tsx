import { ChevronDown, ChevronUp, GripVertical, X } from "lucide-react";
import { type DragEvent, type KeyboardEvent, useState } from "react";
import { dropTarget } from "./move";
import { PresetSiteIcon } from "./PresetSiteIcon";
import { hostOf } from "./site";

/** これより多いときは、この件数まで出して残りをたたむ */
const COLLAPSED_COUNT = 5;

type PresetUrlListProps = {
  urls: string[];
  /** URLが1件だけのときなど、削除させたくないときは false */
  canRemove: boolean;
  onRemove: (index: number) => void;
  onMove: (from: number, to: number) => void;
};

/**
 * プリセットに入っているURLの一覧。左の ⠿ をドラッグするか、⠿ にフォーカスして ↑↓ キーで順番を変えられる。
 * この順番でタブが開く。
 */
export function PresetUrlList({ urls, canRemove, onRemove, onMove }: PresetUrlListProps) {
  const [expanded, setExpanded] = useState(false);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  // ドラッグ中の行を「何番目の行の前」に落とすか（urls.length のときは一番最後）
  const [insertAt, setInsertAt] = useState<number | null>(null);

  const collapsible = urls.length > COLLAPSED_COUNT;
  // ドラッグ中はたたんだ行にも落とせるよう、すべて出す
  const visible =
    collapsible && !expanded && dragFrom === null ? urls.slice(0, COLLAPSED_COUNT) : urls;

  const resetDrag = () => {
    setDragFrom(null);
    setInsertAt(null);
  };

  const handleDragOver = (event: DragEvent<HTMLLIElement>, index: number) => {
    // このリストの中から始めたドラッグだけを受け付ける（ほかのプリセットへは移さない）
    if (dragFrom === null) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const rect = event.currentTarget.getBoundingClientRect();
    const isUpperHalf = event.clientY < rect.top + rect.height / 2;
    setInsertAt(isUpperHalf ? index : index + 1);
  };

  const handleDrop = (event: DragEvent<HTMLLIElement>) => {
    if (dragFrom === null || insertAt === null) return;
    event.preventDefault();
    const to = dropTarget(dragFrom, insertAt);
    if (to !== dragFrom) {
      onMove(dragFrom, to);
    }
    resetDrag();
  };

  const handleHandleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === "ArrowUp" && index > 0) {
      event.preventDefault();
      onMove(index, index - 1);
    } else if (event.key === "ArrowDown" && index < urls.length - 1) {
      event.preventDefault();
      onMove(index, index + 1);
    }
  };

  return (
    <div className="overflow-hidden rounded-[10px] border border-line">
      <ul>
        {visible.map((url, index) => {
          const host = hostOf(url);
          const dropBefore = insertAt === index && dragFrom !== index && dragFrom !== index - 1;
          const dropAfter =
            insertAt === urls.length && index === urls.length - 1 && dragFrom !== index;
          return (
            <li
              key={url}
              onDragOver={(event) => handleDragOver(event, index)}
              onDrop={handleDrop}
              className={`flex min-h-14 items-center gap-2.5 border-t border-line bg-white py-2 pr-2 pl-1.5 first:border-t-0 ${
                dragFrom === index ? "opacity-40" : ""
              } ${dropBefore ? "shadow-[inset_0_3px_0_var(--color-brand)]" : ""} ${
                dropAfter ? "shadow-[inset_0_-3px_0_var(--color-brand)]" : ""
              }`}
            >
              <button
                type="button"
                draggable
                onDragStart={(event) => {
                  setDragFrom(index);
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", url);
                  const row = event.currentTarget.closest("li");
                  if (row) {
                    event.dataTransfer.setDragImage(row, 24, 24);
                  }
                }}
                onDragEnd={resetDrag}
                onKeyDown={(event) => handleHandleKeyDown(event, index)}
                aria-label={`${host}の順番を変える（↑↓キーでも動かせます）`}
                className="flex h-9 w-6 shrink-0 cursor-grab items-center justify-center rounded text-[#9aa9a1] hover:text-muted active:cursor-grabbing"
              >
                <GripVertical size={16} aria-hidden="true" />
              </button>
              <PresetSiteIcon host={host} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-ink">{host}</p>
                <p className="truncate text-[13px] text-muted">{url}</p>
              </div>
              <button
                type="button"
                onClick={() => onRemove(index)}
                disabled={!canRemove}
                aria-label={`${host}をプリセットから外す`}
                title={canRemove ? undefined : "プリセットにはURLが1件以上必要です"}
                className="flex size-8.5 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      {collapsible ? (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="flex h-11 w-full items-center justify-center gap-1.5 border-t border-line bg-sidebar text-sm font-bold text-brand-dark hover:bg-canvas"
        >
          {expanded ? (
            <>
              <ChevronUp size={16} aria-hidden="true" />
              たたむ
            </>
          ) : (
            <>
              <ChevronDown size={16} aria-hidden="true" />
              ほか{urls.length - COLLAPSED_COUNT}件を表示
            </>
          )}
        </button>
      ) : null}
    </div>
  );
}
