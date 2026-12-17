import {
  listPresets,
  type PresetRow,
  reorderPresets,
  StalePresetOrderError,
} from "@tab-tidy/shared";
import { ArrowDown, ArrowUp, Check, Folder, GripVertical, Info, Loader2 } from "lucide-react";
import {
  type DragEvent,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Toast, type ToastState } from "../components/common/Toast";
import { PageHeader } from "../components/layout/PageHeader";
import { dropTarget, moveItem } from "../components/presets/move";
import { supabase } from "../lib/supabase";

/** ポップアップの1ページに出るプリセットの数 */
const POPUP_PAGE_SIZE = 9;

type OrderItem = Pick<PresetRow, "id" | "name" | "urls">;
type SaveState = "idle" | "saving" | "saved";

/**
 * プリセットの並び順を変えるページ（#presets/order）。
 * 動かすたびに、その時点の並び全体を保存する（保存ボタンは無い）。
 */
export function PresetsOrderPage() {
  const [items, setItemsState] = useState<OrderItem[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [toast, setToast] = useState<ToastState | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [insertAt, setInsertAt] = useState<number | null>(null);
  // ↑↓ボタンで動かした後に、同じ行のボタンにフォーカスを戻すため
  const [focusAfterMove, setFocusAfterMove] = useState<{ id: string; dir: "up" | "down" } | null>(
    null,
  );

  // 保存するときは、その時点の最新の並びを送る
  const itemsRef = useRef<OrderItem[]>([]);
  // 保存は順番に送る（古い並びが後から届いて上書きされないように）
  const saveChain = useRef<Promise<void>>(Promise.resolve());
  const pendingSaves = useRef(0);

  const setItems = useCallback((next: OrderItem[]) => {
    itemsRef.current = next;
    setItemsState(next);
  }, []);

  const reload = useCallback(async () => {
    const rows = await listPresets(supabase);
    setItems(rows.map(({ id, name, urls }) => ({ id, name, urls })));
  }, [setItems]);

  useEffect(() => {
    reload().catch((error: unknown) => {
      setLoadError(error instanceof Error ? error.message : "プリセットの取得に失敗しました");
    });
  }, [reload]);

  useEffect(() => {
    if (!focusAfterMove) return;
    const { id, dir } = focusAfterMove;
    const target =
      document.querySelector<HTMLButtonElement>(
        `[data-order-id="${id}"][data-dir="${dir}"]:not(:disabled)`,
      ) ?? document.querySelector<HTMLButtonElement>(`[data-order-id="${id}"]:not(:disabled)`);
    target?.focus();
    setFocusAfterMove(null);
  }, [focusAfterMove]);

  const save = () => {
    pendingSaves.current += 1;
    setSaveState("saving");
    saveChain.current = saveChain.current
      .then(() =>
        reorderPresets(
          supabase,
          itemsRef.current.map((item) => item.id),
        ),
      )
      .then(
        () => undefined,
        async (error: unknown) => {
          setToast({
            message:
              error instanceof StalePresetOrderError
                ? "別の画面でプリセットが変わっていたので、最新の一覧を読み込み直しました。もう一度並べ替えてください"
                : "並び順を保存できませんでした。保存されている並びに戻しました",
          });
          await reload().catch(() => undefined);
        },
      )
      .finally(() => {
        pendingSaves.current -= 1;
        if (pendingSaves.current === 0) {
          setSaveState("saved");
        }
      });
  };

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= itemsRef.current.length) return;
    setItems(moveItem(itemsRef.current, from, to));
    save();
  };

  const resetDrag = () => {
    setDragFrom(null);
    setInsertAt(null);
  };

  const handleDragOver = (event: DragEvent<HTMLLIElement>, index: number) => {
    if (dragFrom === null) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const rect = event.currentTarget.getBoundingClientRect();
    setInsertAt(event.clientY < rect.top + rect.height / 2 ? index : index + 1);
  };

  const handleDrop = (event: DragEvent<HTMLLIElement>) => {
    if (dragFrom === null || insertAt === null) return;
    event.preventDefault();
    move(dragFrom, dropTarget(dragFrom, insertAt));
    resetDrag();
  };

  const handleGripKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      move(index, event.key === "ArrowUp" ? index - 1 : index + 1);
    }
  };

  const header = (
    <PageHeader
      title="プリセットの並び順"
      actions={
        <>
          <p className="flex items-center gap-1.5 text-[13px] text-muted" aria-live="polite">
            {saveState === "saving" ? (
              <>
                <Loader2 size={14} aria-hidden="true" className="animate-spin" />
                保存しています
              </>
            ) : saveState === "saved" ? (
              <>
                <Check size={14} aria-hidden="true" className="text-brand" />
                保存しました
              </>
            ) : null}
          </p>
          <a
            href="#presets"
            className="flex h-10 items-center gap-2 rounded-lg bg-brand px-5 text-sm font-bold text-white hover:bg-brand-dark"
          >
            <Check size={17} aria-hidden="true" />
            完了
          </a>
        </>
      }
    />
  );

  if (loadError) {
    return (
      <>
        {header}
        <p role="alert" className="mt-5 text-sm text-danger">
          {loadError}
        </p>
      </>
    );
  }

  if (!items) {
    return (
      <>
        {header}
        <p className="mt-5 text-sm text-muted">読み込み中...</p>
      </>
    );
  }

  if (items.length === 0) {
    return (
      <>
        {header}
        <div className="mt-5 rounded-2xl border border-line bg-white px-6 py-10 text-center">
          <p className="text-sm text-muted">まだプリセットがありません。</p>
          <a
            href="#presets"
            className="mt-2 inline-block text-sm font-bold text-brand-dark underline"
          >
            プリセット一覧でプリセットを作る
          </a>
        </div>
      </>
    );
  }

  return (
    <>
      {header}
      <div className="mt-5 flex flex-col gap-4">
        <p className="flex gap-2.5 rounded-xl border border-line bg-white px-4 py-3 text-sm leading-6 text-muted">
          <Info size={17} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>
            左の ⠿ をドラッグするか、右の ↑↓ で並び順を変えられます。動かすとすぐに保存されます。
            <strong className="text-ink">上から{POPUP_PAGE_SIZE}個</strong>
            がポップアップの1ページ目に出ます。
          </span>
        </p>

        <ol className="overflow-hidden rounded-2xl border border-line bg-white">
          {items.map((item, index) => {
            const dropBefore = insertAt === index && dragFrom !== index && dragFrom !== index - 1;
            const dropAfter =
              insertAt === items.length && index === items.length - 1 && dragFrom !== index;
            const pageBreak = index > 0 && index % POPUP_PAGE_SIZE === 0;
            const pageNumber = index / POPUP_PAGE_SIZE + 1;
            return (
              <li
                key={item.id}
                onDragOver={(event) => handleDragOver(event, index)}
                onDrop={handleDrop}
                className={`${index > 0 && !pageBreak ? "border-t border-line" : ""} ${
                  dragFrom === index ? "opacity-40" : ""
                }`}
              >
                {pageBreak ? (
                  <div className="flex items-center gap-3 border-t border-line bg-sidebar px-5 py-2.5 text-[13px] font-bold text-brand-dark">
                    <span className="h-px flex-1 bg-brand-line" />
                    ここから下はポップアップの{pageNumber}ページ目
                    <span className="h-px flex-1 bg-brand-line" />
                  </div>
                ) : null}
                <div
                  className={`flex min-h-16 items-center gap-3.5 px-4 py-2 ${
                    pageBreak ? "border-t border-line" : ""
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
                      event.dataTransfer.setData("text/plain", item.name);
                      const row = event.currentTarget.closest("li");
                      if (row) {
                        event.dataTransfer.setDragImage(row, 24, 32);
                      }
                    }}
                    onDragEnd={resetDrag}
                    onKeyDown={(event) => handleGripKeyDown(event, index)}
                    aria-label={`${item.name}の順番を変える（↑↓キーでも動かせます）`}
                    className="flex h-10 w-6 shrink-0 cursor-grab items-center justify-center rounded text-[#9aa9a1] hover:text-muted active:cursor-grabbing"
                  >
                    <GripVertical size={18} aria-hidden="true" />
                  </button>
                  <span className="w-7 shrink-0 text-center text-base font-bold text-muted">
                    {index + 1}
                  </span>
                  <span
                    aria-hidden="true"
                    className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-soft text-brand"
                  >
                    <Folder size={17} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-bold text-ink">{item.name}</p>
                    <p className="text-[13px] text-muted">{item.urls.length}件のタブ</p>
                  </div>
                  {(
                    [
                      ["up", ArrowUp, "上へ", index - 1],
                      ["down", ArrowDown, "下へ", index + 1],
                    ] as const
                  ).map(([dir, Icon, label, to]) => (
                    <button
                      key={dir}
                      type="button"
                      data-order-id={item.id}
                      data-dir={dir}
                      onClick={() => {
                        move(index, to);
                        setFocusAfterMove({ id: item.id, dir });
                      }}
                      disabled={to < 0 || to >= items.length}
                      aria-label={`${item.name}を${label}`}
                      className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-line bg-white text-ink hover:bg-canvas disabled:opacity-30 disabled:hover:bg-white"
                    >
                      <Icon size={17} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {toast ? <Toast {...toast} onClose={() => setToast(null)} /> : null}
    </>
  );
}
