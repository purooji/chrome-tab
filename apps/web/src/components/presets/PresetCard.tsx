import { Plus, SquareDot, Trash2 } from "lucide-react";
import { useState } from "react";
import { PresetTabRow } from "./PresetTabRow";

type PresetCardProps = {
  name: string;
  urls: string[];
  error: string | null;
  onNameChange: (name: string) => void;
  onAddUrl: (url: string) => void;
  onRemoveUrl: (index: number) => void;
  onDelete: () => void;
};

/** プリセット1件分のカード。並び替えはPhase 2でつなぐ */
export function PresetCard({
  name,
  urls,
  error,
  onNameChange,
  onAddUrl,
  onRemoveUrl,
  onDelete,
}: PresetCardProps) {
  const [newUrl, setNewUrl] = useState("");

  const handleAddUrl = () => {
    const trimmed = newUrl.trim();
    if (!trimmed || urls.includes(trimmed)) return;
    onAddUrl(trimmed);
    setNewUrl("");
  };

  return (
    <section className="rounded-2xl border border-line bg-white px-5 py-4">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand"
        >
          <SquareDot size={18} />
        </span>
        <input
          type="text"
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
          placeholder="プリセット名"
          aria-label="プリセット名"
          className="min-w-0 flex-1 text-[17px] leading-6 font-bold text-ink outline-none"
        />
        <button
          type="button"
          onClick={onDelete}
          aria-label={`${name || "プリセット"}を削除`}
          className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted"
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>

      {error ? (
        <p role="alert" className="mt-2 text-xs text-danger">
          {error}
        </p>
      ) : null}

      <div className="mt-4">
        <div className="flex items-baseline gap-3">
          <h3 className="text-sm font-bold text-ink">登録済みのタブ</h3>
          <span className="text-[11px] text-muted">ドラッグして並び替え</span>
        </div>
        <ul className="mt-2 flex flex-col gap-2">
          {urls.map((url, index) => (
            <PresetTabRow key={url} url={url} onRemove={() => onRemoveUrl(index)} />
          ))}
        </ul>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <input
          type="url"
          value={newUrl}
          onChange={(event) => setNewUrl(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              handleAddUrl();
            }
          }}
          placeholder="https://example.com"
          aria-label="追加するURL"
          className="h-10 flex-1 rounded-lg border border-line bg-white px-3 text-sm text-ink"
        />
        <button
          type="button"
          onClick={handleAddUrl}
          className="flex h-10 items-center gap-2 rounded-lg border border-brand px-3 text-sm font-medium text-brand"
        >
          <Plus size={16} aria-hidden="true" />
          URLを追加
        </button>
      </div>
    </section>
  );
}
