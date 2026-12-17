import { Check, Folder, Loader2, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { AddUrlForm } from "./AddUrlForm";
import { PresetSiteIcon } from "./PresetSiteIcon";
import { hostOf } from "./site";
import { checkNewUrl } from "./url-check";

type NewPresetCardProps = {
  onCreate: (input: { name: string; urls: string[] }) => Promise<void>;
  onCancel: () => void;
};

/** 「新しいプリセット」を押すと一覧の上に出る入力カード */
export function NewPresetCard({ onCreate, onCancel }: NewPresetCardProps) {
  const [name, setName] = useState("");
  const [urls, setUrls] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canCreate = name.trim() !== "" && urls.length > 0 && !saving;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!canCreate) return;
    setSaving(true);
    setError(null);
    try {
      await onCreate({ name: name.trim(), urls });
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "作成できませんでした");
      setSaving(false);
    }
  };

  return (
    <section
      aria-labelledby="new-preset-heading"
      className="flex flex-col gap-4 rounded-2xl border-2 border-brand bg-white p-5 shadow-[0_0_0_4px_var(--color-brand-soft)]"
    >
      <h2 id="new-preset-heading" className="text-sm font-bold text-brand-dark">
        新しいプリセット
      </h2>
      <form id="new-preset-form" onSubmit={handleSubmit} className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-brand-soft text-brand"
        >
          <Folder size={18} />
        </span>
        <input
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="プリセットの名前（例：授業用）"
          aria-label="プリセットの名前"
          // biome-ignore lint/a11y/noAutofocus: 「新しいプリセット」を押した直後に名前を入力できるようにする
          autoFocus
          className="h-11 min-w-0 flex-1 rounded-[10px] border border-brand px-3.5 text-base font-bold text-ink outline-none placeholder:font-normal placeholder:text-muted"
        />
      </form>

      <div className="flex flex-col gap-2.5">
        <h3 className="text-sm font-bold text-ink">URLを入れて追加</h3>
        <AddUrlForm
          onAdd={(url) => {
            const message = checkNewUrl(url, urls);
            if (!message) {
              setUrls((prev) => [...prev, url]);
            }
            return message;
          }}
        />
        {urls.length > 0 ? (
          <ul className="overflow-hidden rounded-[10px] border border-line">
            {urls.map((url) => {
              const host = hostOf(url);
              return (
                <li
                  key={url}
                  className="flex min-h-13 items-center gap-2.5 border-t border-line px-3 py-2 first:border-t-0"
                >
                  <PresetSiteIcon host={host} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-ink">{host}</p>
                    <p className="truncate text-[13px] text-muted">{url}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUrls((prev) => prev.filter((item) => item !== url))}
                    aria-label={`${host}を外す`}
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-canvas"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-[13px] text-muted">
            追加したURLがここに並びます。この順番でタブが開きます。
          </p>
        )}
      </div>

      {error ? (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end gap-2.5 border-t border-line pt-4">
        <button
          type="button"
          onClick={onCancel}
          className="h-10 rounded-lg border border-line bg-white px-5 text-sm font-bold text-ink hover:bg-canvas"
        >
          キャンセル
        </button>
        <button
          type="submit"
          form="new-preset-form"
          disabled={!canCreate}
          className="flex h-10 items-center gap-2 rounded-lg bg-brand px-5 text-sm font-bold text-white hover:bg-brand-dark disabled:opacity-50"
        >
          {saving ? (
            <Loader2 size={16} aria-hidden="true" className="animate-spin" />
          ) : (
            <Check size={16} aria-hidden="true" />
          )}
          {urls.length > 0 ? `${urls.length}件のタブで作成する` : "作成する"}
        </button>
      </div>
    </section>
  );
}
