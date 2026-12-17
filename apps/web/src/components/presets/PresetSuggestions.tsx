import type { PresetSuggestion } from "@tab-tidy/shared";
import { Globe, Loader2, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { dismissPresetSuggestion, fetchPresetSuggestions } from "../../lib/extension";

type PresetSuggestionsProps = {
  /** 保存済みのプリセットのURL。これと重なる候補は出さない */
  savedPresetUrls: readonly (readonly string[])[];
  onAdd: (suggestion: PresetSuggestion) => Promise<void>;
};

/**
 * 拡張機能の利用ログから計算した「おすすめプリセット」（#44）。
 * 拡張機能が入っていない、またはログが少なく候補が無いときは何も表示しない。
 * 見た目は最小限（デザインは別途調整）。
 */
export function PresetSuggestions({ savedPresetUrls, onAdd }: PresetSuggestionsProps) {
  const [suggestions, setSuggestions] = useState<PresetSuggestion[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // 配列の参照ではなく中身が変わったときだけ再計算する
  const savedKey = JSON.stringify(savedPresetUrls);

  // biome-ignore lint/correctness/useExhaustiveDependencies: savedKey・reloadKey を再計算のきっかけとして使う
  useEffect(() => {
    let cancelled = false;
    const existingPresets = (JSON.parse(savedKey) as string[][]).map((urls) => ({ urls }));
    fetchPresetSuggestions(existingPresets)
      .then((next) => {
        if (!cancelled) {
          setSuggestions(next ?? []);
        }
      })
      .catch((loadError: unknown) => {
        // おすすめはおまけの機能なので、失敗してもプリセットの編集は続けられるようにする
        console.error("おすすめプリセットを取得できませんでした。", loadError);
      });
    return () => {
      cancelled = true;
    };
  }, [savedKey, reloadKey]);

  if (suggestions.length === 0) {
    return null;
  }

  const run = async (
    suggestion: PresetSuggestion,
    action: () => Promise<void>,
    fallback: string,
  ) => {
    setBusyId(suggestion.id);
    setError(null);
    try {
      await action();
    } catch (actionError) {
      console.error(actionError);
      setError(actionError instanceof Error ? actionError.message : fallback);
    } finally {
      setBusyId(null);
    }
  };

  // 追加すると保存済みプリセットに加わり、savedKey が変わって候補から外れる
  const handleAdd = (suggestion: PresetSuggestion) =>
    run(suggestion, () => onAdd(suggestion), "プリセットを追加できませんでした");

  const handleDismiss = (suggestion: PresetSuggestion) =>
    run(
      suggestion,
      async () => {
        await dismissPresetSuggestion(suggestion.id);
        setReloadKey((key) => key + 1);
      },
      "おすすめを非表示にできませんでした",
    );

  return (
    <section aria-labelledby="preset-suggestions-heading" className="flex flex-col gap-3">
      <div>
        <h2 id="preset-suggestions-heading" className="text-[15px] font-bold text-ink">
          おすすめプリセット
        </h2>
        <p className="text-xs text-muted">よく一緒に開いているタブの組み合わせです</p>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}

      <ul className="flex flex-col gap-2">
        {suggestions.map((suggestion) => (
          <li
            key={suggestion.id}
            className="flex items-center gap-3 rounded-xl border border-line bg-white px-4 py-3"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="truncate text-sm font-bold text-ink">{suggestion.name}</span>
              <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
                <Globe size={12} aria-hidden="true" className="shrink-0" />
                <span className="truncate">{suggestion.urls.join(", ")}</span>
              </span>
              <span className="text-xs text-muted">{suggestion.support}回一緒に開きました</span>
            </div>
            <button
              type="button"
              onClick={() => handleAdd(suggestion)}
              disabled={busyId !== null}
              className="flex shrink-0 items-center gap-1 rounded-lg bg-brand px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60"
            >
              {busyId === suggestion.id ? (
                <Loader2 size={14} aria-hidden="true" className="animate-spin" />
              ) : (
                <Plus size={14} aria-hidden="true" />
              )}
              追加
            </button>
            <button
              type="button"
              onClick={() => handleDismiss(suggestion)}
              disabled={busyId !== null}
              className="flex shrink-0 items-center gap-1 rounded-lg border border-line px-3 py-1.5 text-xs font-bold text-muted disabled:opacity-60"
            >
              <X size={14} aria-hidden="true" />
              表示しない
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
