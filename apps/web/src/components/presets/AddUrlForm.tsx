import { Plus } from "lucide-react";
import { type FormEvent, useState } from "react";

type AddUrlFormProps = {
  /** 追加できたら null、できなかったら理由を返す */
  onAdd: (url: string) => string | null;
};

/** URLを貼り付けて追加する入力欄 */
export function AddUrlForm({ onAdd }: AddUrlFormProps) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const url = value.trim();
    if (!url) return;
    const message = onAdd(url);
    setError(message);
    if (!message) {
      setValue("");
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="flex gap-2">
        <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-line bg-white px-3 text-muted focus-within:border-brand">
          <Plus size={16} aria-hidden="true" className="shrink-0" />
          <input
            type="text"
            inputMode="url"
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setError(null);
            }}
            placeholder="URLを貼り付けて追加"
            aria-label="追加するURL"
            className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted"
          />
        </label>
        <button
          type="submit"
          disabled={!value.trim()}
          className="h-10 shrink-0 rounded-lg bg-brand-soft px-4 text-sm font-bold text-brand-dark hover:bg-brand-line disabled:opacity-50"
        >
          追加
        </button>
      </div>
      {error ? (
        <p role="alert" className="mt-1.5 text-[13px] text-danger">
          {error}
        </p>
      ) : null}
    </form>
  );
}
