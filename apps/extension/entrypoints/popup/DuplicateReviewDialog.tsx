import { useEffect, useRef } from "react";
import { formatSinceLastAccess } from "../../utils/unused-tabs";

type Props = {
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

export default function DuplicateReviewDialog({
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

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="duplicate-review"
      aria-labelledby="duplicate-review-heading"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <header className="duplicate-review-header">
        <h2 id="duplicate-review-heading">閉じるタブ（{candidates.length}件）</h2>
        <div className="duplicate-review-actions">
          <button type="button" className="edit-button" disabled={busy} onClick={onCancel}>
            キャンセル
          </button>
          <button
            type="button"
            className="edit-button"
            disabled={busy || selectedIds.size === 0}
            onClick={onConfirm}
          >
            {busy ? "確認中…" : `${selectedIds.size}件を閉じる`}
          </button>
        </div>
      </header>
      <p role="status" hidden={!message}>
        {message}
      </p>
      <ul className="duplicate-review-list">
        {candidates.map(({ id, title, url, lastAccessed }) => (
          <li key={id}>
            <label>
              <input
                type="checkbox"
                checked={selectedIds.has(id)}
                disabled={busy}
                onChange={(event) => onToggle(id, event.currentTarget.checked)}
              />
              <span>
                <strong>{title}</strong>
                {lastAccessed !== undefined && (
                  <span className="detail last-accessed">
                    {formatSinceLastAccess(lastAccessed, now)}に表示
                  </span>
                )}
                <span className="detail">{url}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </dialog>
  );
}
