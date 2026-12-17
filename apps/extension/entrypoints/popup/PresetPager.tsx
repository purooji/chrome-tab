import type { PresetSummary } from "@tab-tidy/shared";
import { ChevronLeft, ChevronRight, Folder } from "lucide-react";
import { type PointerEvent, type ReactNode, useEffect, useRef } from "react";
import {
  clampPage,
  gridRows,
  pageCount,
  pageItems,
  pageStepFromDelta,
} from "../../utils/preset-pages";
import { partitionPresetUrls } from "../../utils/preset-urls";

type Props = {
  presets: readonly PresetSummary[];
  page: number;
  onPageChange: (page: number) => void;
  openingId: string | null;
  onOpen: (preset: PresetSummary) => void;
};

/** ホイール1回でページが何枚も進まないよう、切り替えた直後はしばらく受け付けない */
const WHEEL_LOCK_MS = 450;

function presetDetail(opening: boolean, openable: string[], skipped: string[]): string {
  if (opening) return "開いています…";
  if (openable.length === 0) return "開けるURLなし";
  if (skipped.length > 0) return `${openable.length}件のタブ（${skipped.length}件除外）`;
  return `${openable.length}件のタブ`;
}

/** 「‹ 1 / 2 ›」の矢印。プリセットの見出しの右に置く */
export function PageArrows({
  page,
  total,
  onPageChange,
}: {
  page: number;
  total: number;
  onPageChange: (page: number) => void;
}): ReactNode {
  const pages = pageCount(total);
  if (pages <= 1) return null;
  return (
    <div className="page-arrows">
      <button
        type="button"
        aria-label="前のページ"
        disabled={page === 0}
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeft size={16} aria-hidden="true" />
      </button>
      <span aria-live="polite">
        {page + 1} / {pages}
      </span>
      <button
        type="button"
        aria-label="次のページ"
        disabled={page >= pages - 1}
        onClick={() => onPageChange(page + 1)}
      >
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * プリセットを9個（3列×3行）ずつのページで出す。
 * 横スワイプ・マウスホイールでもページを切り替えられる。ページを切り替えても高さは変わらない。
 */
export default function PresetPager({ presets, page, onPageChange, openingId, onOpen }: Props) {
  const pages = pageCount(presets.length);
  const current = clampPage(page, presets.length);
  const wheelLockedUntil = useRef(0);
  const swipeStartX = useRef<number | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  // ホイールの既定の動き（スクロール）を止めるため、passive でない listener を付ける
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid || pages <= 1) return;
    const handleWheel = (event: WheelEvent) => {
      const step = pageStepFromDelta(event.deltaX, event.deltaY);
      if (step === 0) return;
      event.preventDefault();
      if (Date.now() < wheelLockedUntil.current) return;
      const next = clampPage(current + step, presets.length);
      if (next !== current) {
        wheelLockedUntil.current = Date.now() + WHEEL_LOCK_MS;
        onPageChange(next);
      }
    };
    grid.addEventListener("wheel", handleWheel, { passive: false });
    return () => grid.removeEventListener("wheel", handleWheel);
  }, [current, pages, presets.length, onPageChange]);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    swipeStartX.current = event.clientX;
  };
  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (swipeStartX.current === null) return;
    // 左へスワイプ（指が左へ動く）と次のページ
    const step = pageStepFromDelta(swipeStartX.current - event.clientX, 0, 40);
    swipeStartX.current = null;
    if (step !== 0) onPageChange(clampPage(current + step, presets.length));
  };

  return (
    <div className="preset-pager">
      <div
        ref={gridRef}
        className="presets"
        style={{ gridTemplateRows: `repeat(${gridRows(presets.length)}, 70px)` }}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          swipeStartX.current = null;
        }}
      >
        {pageItems(presets, current).map((preset) => {
          const { openable, skipped } = partitionPresetUrls(preset.urls);
          return (
            <button
              type="button"
              className="preset"
              key={preset.id}
              disabled={openable.length === 0 || openingId !== null}
              aria-busy={openingId === preset.id}
              onClick={() => onOpen(preset)}
            >
              <span className="label">
                <Folder size={17} aria-hidden="true" />
                <span className="preset-name">{preset.name}</span>
              </span>
              <span className="detail">
                {presetDetail(openingId === preset.id, openable, skipped)}
              </span>
            </button>
          );
        })}
      </div>
      {pages > 1 ? (
        <div className="page-dots">
          {Array.from({ length: pages }, (_, index) => (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: ページ番号そのものがキー
              key={index}
              type="button"
              aria-label={`${index + 1}ページ目`}
              aria-current={index === current ? "page" : undefined}
              onClick={() => onPageChange(index)}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
