import { Copy, Folder, PenLine, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Menu } from "../common/Menu";
import { AddUrlForm } from "./AddUrlForm";
import { PresetUrlList } from "./PresetUrlList";

type PresetCardProps = {
  name: string;
  urls: string[];
  error: string | null;
  onRename: (name: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  /** 追加できたら null、できなかったら理由を返す */
  onAddUrl: (url: string) => string | null;
  onRemoveUrl: (index: number) => void;
  onMoveUrl: (from: number, to: number) => void;
};

/** プリセット1件分のカード。変更はその場で保存される */
export function PresetCard({
  name,
  urls,
  error,
  onRename,
  onDuplicate,
  onDelete,
  onAddUrl,
  onRemoveUrl,
  onMoveUrl,
}: PresetCardProps) {
  const [editingName, setEditingName] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isEditing = editingName !== null;

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.select();
    }
  }, [isEditing]);

  const commitName = () => {
    if (editingName === null) return;
    const trimmed = editingName.trim();
    setEditingName(null);
    // 空にしたときや変えていないときは保存しない（元の名前に戻る）
    if (trimmed && trimmed !== name) {
      onRename(trimmed);
    }
  };

  return (
    <section className="flex flex-col gap-3.5 rounded-2xl border border-line bg-white p-4">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-soft text-brand"
        >
          <Folder size={18} />
        </span>
        <div className="min-w-0 flex-1">
          {isEditing ? (
            <input
              ref={inputRef}
              type="text"
              value={editingName}
              onChange={(event) => setEditingName(event.target.value)}
              onBlur={commitName}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commitName();
                } else if (event.key === "Escape") {
                  setEditingName(null);
                }
              }}
              aria-label="プリセットの名前"
              className="h-8 w-full rounded-md border border-brand px-2 text-[17px] font-bold text-ink outline-none"
            />
          ) : (
            <h2 className="truncate text-[17px] leading-7 font-bold text-ink">{name}</h2>
          )}
          <p className="text-[13px] text-muted">{urls.length}件のタブ</p>
        </div>
        <Menu
          label={`${name}のメニュー`}
          items={[
            { label: "名前を変更", icon: PenLine, onSelect: () => setEditingName(name) },
            { label: "複製する", icon: Copy, onSelect: onDuplicate },
            {
              label: "プリセットを削除",
              icon: Trash2,
              onSelect: onDelete,
              danger: true,
              separatorBefore: true,
            },
          ]}
        />
      </div>

      {error ? (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-[13px] text-danger">
          {error}
        </p>
      ) : null}

      <PresetUrlList
        urls={urls}
        canRemove={urls.length > 1}
        onRemove={onRemoveUrl}
        onMove={onMoveUrl}
      />
      <AddUrlForm onAdd={onAddUrl} />
    </section>
  );
}
