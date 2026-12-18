import { ChevronDown, Clock, Copy } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReviewKind } from "../../utils/tab-review";
import { formatSinceLastAccess } from "../../utils/unused-tabs";

type Props = {
  /** 重複・未使用のどちらを閉じるか（見出しとアイコンに使う） */
  kind: ReviewKind;
  candidates: readonly { id: number; title: string; url: string; lastAccessed?: number }[];
  /** 「〇日前に表示」の基準にする今の時刻 */
  now: number;
  selectedIds: ReadonlySet<number>;
  onToggle: (id: number, checked: boolean) => void;
  busy: boolean;
  message: string;
  onCancel: () => void;
  onConfirm: () => void;
};

const HEADINGS: Record<ReviewKind, { title: string; icon: typeof Copy }> = {
  duplicates: { title: "重複タブ", icon: Copy },
  unused: { title: "見ていないタブ", icon: Clock },
};

/** 一覧に出すURL。https:// と末尾の / は省く */
function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

/** サイトの頭文字（ファビコンの代わり） */
function siteInitial(url: string): string {
  try {
    return (
      new URL(url).hostname
        .replace(/^www\./, "")
        .charAt(0)
        .toUpperCase() || "?"
    );
  } catch {
    return "?";
  }
}

export default function DuplicateReviewDialog({
  kind,
  candidates,
  now,
  selectedIds,
  onToggle,
  busy,
  message,
  onCancel,
  onConfirm,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { title, icon: Icon } = HEADINGS[kind];
  const listRef = useRef<HTMLUListElement>(null);
  // 一覧の下にまだ行が隠れているか。隠れている間は、下の端をぼかして「続きがある」ことを示す
  const [hasMore, setHasMore] = useState(false);

  const updateHasMore = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    setHasMore(list.scrollTop + list.clientHeight < list.scrollHeight - 4);
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: 候補の数が変わったら測り直す
  useEffect(() => {
    updateHasMore();
  }, [candidates.length, updateHasMore]);

  useEffect(() => {
    const dialog = dialogRef.current;
    // ポップアップの高さは中身で決まるので、開いている間はポップアップを高くする（style.css）
    document.documentElement.classList.add("reviewing");
    dialog?.showModal();
    // 開いた直後に「キャンセル」へフォーカスの枠が出ないよう、ダイアログ自体にフォーカスを置く
    dialog?.focus();
    // 開いて大きさが決まってから、一覧に続きがあるかを測る
    updateHasMore();
    return () => {
      dialog?.close();
      document.documentElement.classList.remove("reviewing");
    };
  }, [updateHasMore]);

  return (
    <dialog
      ref={dialogRef}
      className="review-dialog"
      aria-labelledby="review-dialog-heading"
      tabIndex={-1}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <header className="review-dialog-header">
        <span className={`review-dialog-icon review-dialog-icon-${kind}`} aria-hidden="true">
          <Icon size={18} />
        </span>
        <div className="review-dialog-title">
          <h2 id="review-dialog-heading">{title}</h2>
          <p>チェックしたタブを閉じます</p>
        </div>
        <div className="review-dialog-actions">
          <button type="button" className="review-cancel" disabled={busy} onClick={onCancel}>
            キャンセル
          </button>
          <button
            type="button"
            className="review-confirm"
            disabled={busy || selectedIds.size === 0}
            onClick={onConfirm}
          >
            {busy ? "確認中…" : `${selectedIds.size}件を閉じる`}
          </button>
        </div>
      </header>

      <div className={hasMore ? "review-list-wrap has-more" : "review-list-wrap"}>
        <ul ref={listRef} className="review-list" onScroll={updateHasMore}>
          {candidates.map(({ id, title: tabTitle, url, lastAccessed }) => {
            const checked = selectedIds.has(id);
            return (
              <li key={id} className={checked ? "review-row is-closing" : "review-row"}>
                <label>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={busy}
                    onChange={(event) => onToggle(id, event.currentTarget.checked)}
                  />
                  <span className="review-site" aria-hidden="true">
                    {siteInitial(url)}
                  </span>
                  <span className="review-text">
                    <strong>{tabTitle}</strong>
                    <span className="review-url">{shortUrl(url)}</span>
                  </span>
                  {lastAccessed !== undefined && (
                    <span className="review-time">
                      {formatSinceLastAccess(lastAccessed, now)}に表示
                    </span>
                  )}
                </label>
              </li>
            );
          })}
        </ul>
      </div>
      {hasMore ? (
        <p className="review-more">
          <ChevronDown size={14} aria-hidden="true" />
          下にスクロールすると、残りのタブも見られます（全{candidates.length}件）
        </p>
      ) : null}

      <p role="status" className="review-message" hidden={!message}>
        {message}
      </p>
    </dialog>
  );
}
