import {
  createPreset,
  deletePreset,
  listPresets,
  type PresetRow,
  type PresetSuggestion,
  reorderPresets,
  updatePreset,
} from "@tab-tidy/shared";
import { Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Toast, type ToastState } from "../components/common/Toast";
import { PageHeader } from "../components/layout/PageHeader";
import { moveItem } from "../components/presets/move";
import { NewPresetCard } from "../components/presets/NewPresetCard";
import { PresetCard } from "../components/presets/PresetCard";
import { PresetSuggestions } from "../components/presets/PresetSuggestions";
import { PresetsEmptyState } from "../components/presets/PresetsEmptyState";
import { hostOf } from "../components/presets/site";
import type { Preset } from "../components/presets/types";
import { checkNewUrl } from "../components/presets/url-check";
import { supabase } from "../lib/supabase";

function toMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function toPreset({ id, name, urls }: PresetRow): Preset {
  return { id, name, urls };
}

/** list の index 番目に item を入れた新しい配列を返す */
function insertAt<T>(list: readonly T[], index: number, item: T): T[] {
  return [...list.slice(0, index), item, ...list.slice(index)];
}

/**
 * プリセット一覧のページ。変更はその場で保存する（保存ボタンは無い）。
 * 画面を先に変えてから保存し、失敗したらサーバーの内容を読み込み直して元に戻す。
 */
export function PresetsPage() {
  const [presets, setPresetsState] = useState<Preset[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cardErrors, setCardErrors] = useState<Record<string, string>>({});
  const [creating, setCreating] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  // 作成・複製したプリセットまでスクロールするため
  const [scrollToId, setScrollToId] = useState<string | null>(null);

  // 続けて操作したときに古い一覧をもとに保存しないよう、最新の一覧をすぐ読めるようにしておく
  const presetsRef = useRef<Preset[]>([]);
  // 同じプリセットの保存は順番に送る（あとから送った内容が先に届いて上書きされないように）
  const saveQueues = useRef(new Map<string, Promise<void>>());

  const setPresets = useCallback((next: Preset[]) => {
    presetsRef.current = next;
    setPresetsState(next);
  }, []);

  const reload = useCallback(async () => {
    const rows = await listPresets(supabase);
    setPresets(rows.map(toPreset));
  }, [setPresets]);

  useEffect(() => {
    reload().catch((error: unknown) => {
      setLoadError(toMessage(error, "プリセットの取得に失敗しました"));
    });
  }, [reload]);

  useEffect(() => {
    if (!scrollToId) return;
    document
      .getElementById(`preset-${scrollToId}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
    setScrollToId(null);
  }, [scrollToId]);

  const setCardError = (id: string, message: string | null) => {
    setCardErrors((prev) => {
      const next = { ...prev };
      if (message) {
        next[id] = message;
      } else {
        delete next[id];
      }
      return next;
    });
  };

  /** 1件のプリセットを変えて、すぐに保存する */
  const changePreset = (id: string, update: (preset: Preset) => Preset) => {
    const current = presetsRef.current.find((preset) => preset.id === id);
    if (!current) return;
    const next = update(current);
    setPresets(presetsRef.current.map((preset) => (preset.id === id ? next : preset)));
    setCardError(id, null);

    const previous = saveQueues.current.get(id) ?? Promise.resolve();
    const task = previous
      .then(() => updatePreset(supabase, id, { name: next.name, urls: next.urls }))
      .then(
        () => undefined,
        async (error: unknown) => {
          setCardError(
            id,
            `保存できませんでした（${toMessage(error, "通信エラー")}）。保存されている内容に戻しました。`,
          );
          await reload().catch(() => undefined);
        },
      );
    saveQueues.current.set(id, task);
  };

  const addPreset = async (input: { name: string; urls: string[] }, index?: number) => {
    const created = toPreset(await createPreset(supabase, input));
    const list = presetsRef.current;
    const position = index ?? list.length;
    const next = insertAt(list, position, created);
    setPresets(next);
    setScrollToId(created.id);
    // 作ったプリセットはDBでは一番最後に入るので、途中に入れたときは並び順も保存する
    if (position < list.length) {
      reorderPresets(
        supabase,
        next.map((preset) => preset.id),
      ).catch(() => reload().catch(() => undefined));
    }
    return created;
  };

  const handleCreate = async (input: { name: string; urls: string[] }) => {
    await addPreset(input);
    setCreating(false);
    setToast({ message: `「${input.name}」を作成しました` });
  };

  const handleAddSuggestion = async ({ name, urls }: PresetSuggestion) => {
    await addPreset({ name, urls });
    setToast({ message: `「${name}」を追加しました` });
  };

  const handleDuplicate = async (preset: Preset) => {
    const index = presetsRef.current.findIndex((item) => item.id === preset.id);
    try {
      // 元のプリセットのすぐ後ろに並べる
      await addPreset({ name: `${preset.name}のコピー`, urls: preset.urls }, index + 1);
      setToast({ message: `「${preset.name}」を複製しました` });
    } catch (error) {
      setCardError(preset.id, `複製できませんでした（${toMessage(error, "通信エラー")}）`);
    }
  };

  const handleDelete = async (preset: Preset) => {
    const index = presetsRef.current.findIndex((item) => item.id === preset.id);
    try {
      // 保存中の変更があれば、それが終わってから消す
      await saveQueues.current.get(preset.id);
      await deletePreset(supabase, preset.id);
    } catch (error) {
      setCardError(preset.id, `削除できませんでした（${toMessage(error, "通信エラー")}）`);
      return;
    }
    saveQueues.current.delete(preset.id);
    setCardError(preset.id, null);
    setPresets(presetsRef.current.filter((item) => item.id !== preset.id));
    setToast({
      message: `「${preset.name}」を削除しました`,
      action: {
        label: "元に戻す",
        onClick: () => {
          addPreset({ name: preset.name, urls: preset.urls }, index).catch((error: unknown) => {
            setToast({ message: `元に戻せませんでした（${toMessage(error, "通信エラー")}）` });
          });
        },
      },
    });
  };

  const handleRemoveUrl = (preset: Preset, index: number) => {
    const url = preset.urls[index];
    if (url === undefined) return;
    changePreset(preset.id, (current) => ({
      ...current,
      urls: current.urls.filter((item) => item !== url),
    }));
    setToast({
      message: `${hostOf(url)} を「${preset.name}」から外しました`,
      action: {
        label: "元に戻す",
        onClick: () =>
          changePreset(preset.id, (current) =>
            current.urls.includes(url)
              ? current
              : { ...current, urls: insertAt(current.urls, index, url) },
          ),
      },
    });
  };

  if (loadError) {
    return (
      <>
        <PageHeader title="プリセット" />
        <p role="alert" className="mt-5 text-sm text-danger">
          {loadError}
        </p>
      </>
    );
  }

  if (!presets) {
    return (
      <>
        <PageHeader title="プリセット" />
        <p className="mt-5 text-sm text-muted">読み込み中...</p>
      </>
    );
  }

  const isEmpty = presets.length === 0;
  const savedPresetUrls = presets.map((preset) => preset.urls);

  return (
    <>
      <PageHeader
        title="プリセット"
        actions={
          isEmpty ? null : (
            <button
              type="button"
              onClick={() => setCreating(true)}
              disabled={creating}
              className="flex h-10 items-center gap-2 rounded-lg bg-brand px-4.5 text-sm font-bold text-white hover:bg-brand-dark disabled:opacity-50"
            >
              <Plus size={17} aria-hidden="true" />
              新しいプリセット
            </button>
          )
        }
      />

      <div className="mt-5 flex flex-col gap-5">
        {creating ? (
          <NewPresetCard onCreate={handleCreate} onCancel={() => setCreating(false)} />
        ) : null}

        {isEmpty ? (
          creating ? null : (
            <PresetsEmptyState
              onCreate={() => setCreating(true)}
              suggestions={
                <PresetSuggestions
                  variant="panel"
                  savedPresetUrls={savedPresetUrls}
                  onAdd={handleAddSuggestion}
                />
              }
            />
          )
        ) : (
          <>
            <PresetSuggestions
              variant="strip"
              savedPresetUrls={savedPresetUrls}
              onAdd={handleAddSuggestion}
            />
            <div className="grid grid-cols-1 items-start gap-5 min-[1180px]:grid-cols-2">
              {presets.map((preset) => (
                <div key={preset.id} id={`preset-${preset.id}`} className="scroll-mt-6">
                  <PresetCard
                    name={preset.name}
                    urls={preset.urls}
                    error={cardErrors[preset.id] ?? null}
                    onRename={(name) =>
                      changePreset(preset.id, (current) => ({ ...current, name }))
                    }
                    onDuplicate={() => handleDuplicate(preset)}
                    onDelete={() => handleDelete(preset)}
                    onAddUrl={(url) => {
                      const message = checkNewUrl(url, preset.urls);
                      if (!message) {
                        changePreset(preset.id, (current) => ({
                          ...current,
                          urls: [...current.urls, url],
                        }));
                      }
                      return message;
                    }}
                    onRemoveUrl={(index) => handleRemoveUrl(preset, index)}
                    onMoveUrl={(from, to) =>
                      changePreset(preset.id, (current) => ({
                        ...current,
                        urls: moveItem(current.urls, from, to),
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {toast ? <Toast {...toast} onClose={() => setToast(null)} /> : null}
    </>
  );
}
