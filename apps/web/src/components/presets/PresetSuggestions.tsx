import { isOpenSuggestionsRequested, type PresetSuggestion } from "@tab-tidy/shared";
import { ChevronDown, Loader2, Plus, Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { dismissPresetSuggestion, fetchPresetSuggestions } from "../../lib/extension";
import { PresetSiteIcon } from "./PresetSiteIcon";
import { hostOf } from "./site";

const COLLAPSED_STORAGE_KEY = "protab:preset-suggestions-collapsed";

type PresetSuggestionsProps = {
  /** 保存済みのプリセットのURL。これと重なる候補は出さない */
  savedPresetUrls: readonly (readonly string[])[];
  onAdd: (suggestion: PresetSuggestion) => Promise<void>;
  /**
   * strip: プリセット一覧の上に出す、たためる帯（最大2件）
   * panel: プリセットが無いときの案内の中に出す（最大3件）
   */
  variant: "strip" | "panel";
};

function readCollapsed(): boolean {
  // ダッシュボードの「提案を見る」から来たときは、たたんであっても開いて出す（たたんだ設定は変えない）
  if (isOpenSuggestionsRequested(window.location.search)) {
    return false;
  }
  try {
    return localStorage.getItem(COLLAPSED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * 拡張機能の利用ログから計算した「おすすめプリセット」（#44）。
 * 拡張機能が入っていない、またはログが少なく候補が無いときは何も表示しない。
 */
export function PresetSuggestions({ savedPresetUrls, onAdd, variant }: PresetSuggestionsProps) {
  const [suggestions, setSuggestions] = useState<PresetSuggestion[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // 帯をたたんだかどうかは、次に開いたときも覚えておく
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const limit = variant === "strip" ? 2 : 3;

  // 配列の参照ではなく中身が変わったときだけ再計算する
  const savedKey = JSON.stringify(savedPresetUrls);

  // biome-ignore lint/correctness/useExhaustiveDependencies: savedKey・reloadKey を再計算のきっかけとして使う
  useEffect(() => {
    let cancelled = false;
    const existingPresets = (JSON.parse(savedKey) as string[][]).map((urls) => ({ urls }));
    fetchPresetSuggestions(existingPresets, limit)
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
  }, [savedKey, reloadKey, limit]);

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

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(COLLAPSED_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // 保存できなくても、この画面の中でたたむことはできる
    }
  };

  const isOpen = variant === "panel" || !collapsed;

  const list = (
    <ul className="flex flex-col gap-2">
      {suggestions.map((suggestion) => {
        const hosts = suggestion.urls.map(hostOf);
        return (
          <li
            key={suggestion.id}
            className="flex items-center gap-3.5 rounded-xl border border-line bg-white px-4 py-3"
          >
            <span className="flex shrink-0 gap-0.5" aria-hidden="true">
              {hosts.slice(0, 3).map((host) => (
                <PresetSiteIcon key={host} host={host} size="sm" />
              ))}
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-bold text-ink">{suggestion.name}</span>
              <span className="truncate text-[13px] text-muted">{hosts.join(", ")}</span>
              <span className="text-xs text-muted">{suggestion.support}回一緒に開きました</span>
            </div>
            <button
              type="button"
              onClick={() => handleAdd(suggestion)}
              disabled={busyId !== null}
              className="flex h-9 shrink-0 items-center gap-1 rounded-lg bg-brand px-3.5 text-[13px] font-bold text-white hover:bg-brand-dark disabled:opacity-60"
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
              className="flex h-9 shrink-0 items-center gap-1 rounded-lg border border-line bg-white px-3 text-[13px] font-bold text-muted hover:bg-canvas disabled:opacity-60"
            >
              <X size={14} aria-hidden="true" />
              表示しない
            </button>
          </li>
        );
      })}
    </ul>
  );

  const errorMessage = error ? (
    <p role="alert" className="text-sm text-danger">
      {error}
    </p>
  ) : null;

  if (variant === "panel") {
    return (
      <section
        aria-labelledby="preset-suggestions-heading"
        className="flex flex-col gap-3 border-t border-line pt-6"
      >
        <h2
          id="preset-suggestions-heading"
          className="flex items-center gap-2 text-[15px] font-bold text-ink"
        >
          <Sparkles size={17} aria-hidden="true" className="text-brand" />
          おすすめプリセット
          <span className="text-[13px] font-normal text-muted">
            よく一緒に開いているタブの組み合わせです
          </span>
        </h2>
        {errorMessage}
        {list}
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-brand-line bg-brand-soft/50">
      <button
        type="button"
        onClick={toggleCollapsed}
        aria-expanded={isOpen}
        className="flex w-full items-center gap-2 px-4 py-3 text-left"
      >
        <Sparkles size={17} aria-hidden="true" className="text-brand" />
        <span className="text-[15px] font-bold text-ink">おすすめプリセット</span>
        <span className="rounded-full bg-white px-2 text-xs font-bold text-brand-dark">
          {suggestions.length}
        </span>
        <span className="min-w-0 truncate text-[13px] text-muted">
          よく一緒に開いているタブの組み合わせです
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-1 text-[13px] font-bold text-brand-dark">
          {isOpen ? "たたむ" : "見る"}
          <ChevronDown
            size={16}
            aria-hidden="true"
            className={isOpen ? "rotate-180 transition-transform" : "transition-transform"}
          />
        </span>
      </button>
      {isOpen ? (
        <div className="flex flex-col gap-2 px-4 pb-4">
          {errorMessage}
          {list}
        </div>
      ) : null}
    </section>
  );
}
