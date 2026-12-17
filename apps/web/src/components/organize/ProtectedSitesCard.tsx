import { Plus, ShieldCheck, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toSiteHost } from "./tabs";

type ProtectedSitesCardProps = {
  sites: string[];
  onAdd: (host: string) => void;
  onRemove: (host: string) => void;
};

/** いつも守るサイト。ここに入れたサイトのタブは、整理しても閉じない */
export function ProtectedSitesCard({ sites, onAdd, onRemove }: ProtectedSitesCardProps) {
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const host = toSiteHost(value);
    if (!host) {
      setError("サイトのURLかドメイン（例：mail.google.com）を入れてください");
      return;
    }
    if (sites.includes(host)) {
      setError("このサイトはもう入っています");
      return;
    }
    onAdd(host);
    setValue("");
    setError(null);
    setAdding(false);
  };

  return (
    <section
      aria-labelledby="protected-sites-heading"
      className="flex flex-col gap-3.5 rounded-2xl border border-line bg-white p-5"
    >
      <div className="flex items-baseline gap-3">
        <h2
          id="protected-sites-heading"
          className="flex items-center gap-2 text-base font-bold text-ink"
        >
          <ShieldCheck size={18} aria-hidden="true" className="text-brand" />
          いつも守るサイト
        </h2>
        <p className="text-[13px] text-muted">ここに入れたサイトのタブは、整理しても閉じません</p>
      </div>

      <ul className="flex flex-wrap gap-2">
        {sites.length === 0 ? (
          <li className="text-sm text-muted">まだありません</li>
        ) : (
          sites.map((site) => (
            <li
              key={site}
              className="flex h-9 items-center gap-1 rounded-lg border border-line bg-white pr-1 pl-3 text-sm text-ink"
            >
              {site}
              <button
                type="button"
                onClick={() => onRemove(site)}
                aria-label={`${site}をいつも守るサイトから外す`}
                className="flex size-7 items-center justify-center rounded-md text-muted hover:bg-canvas"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))
        )}
      </ul>

      {adding ? (
        <form onSubmit={handleSubmit} className="flex flex-col gap-1.5">
          <div className="flex gap-2">
            <input
              type="text"
              inputMode="url"
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                setError(null);
              }}
              placeholder="URLかドメインを入力（例：mail.google.com）"
              aria-label="いつも守るサイトのURLかドメイン"
              // biome-ignore lint/a11y/noAutofocus: 「サイトを追加」を押した直後に入力できるようにする
              autoFocus
              className="h-10 min-w-0 flex-1 rounded-lg border border-line px-3 text-sm text-ink outline-none focus:border-brand"
            />
            <button
              type="submit"
              className="h-10 rounded-lg bg-brand px-4 text-sm font-bold text-white hover:bg-brand-dark"
            >
              追加
            </button>
            <button
              type="button"
              onClick={() => {
                setAdding(false);
                setValue("");
                setError(null);
              }}
              className="h-10 rounded-lg border border-line bg-white px-4 text-sm font-bold text-ink hover:bg-canvas"
            >
              キャンセル
            </button>
          </div>
          {error ? (
            <p role="alert" className="text-[13px] text-danger">
              {error}
            </p>
          ) : null}
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="flex h-9 w-fit items-center gap-1.5 rounded-lg bg-brand-soft px-3.5 text-sm font-bold text-brand-dark hover:bg-brand-line"
        >
          <Plus size={16} aria-hidden="true" />
          サイトを追加
        </button>
      )}
    </section>
  );
}
