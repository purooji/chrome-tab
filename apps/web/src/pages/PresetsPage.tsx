import {
  createPreset,
  deletePreset,
  listPresets,
  presetInputSchema,
  updatePreset,
} from "@tab-tidy/shared";
import { Check, Loader2, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { PresetCard } from "../components/presets/PresetCard";
import type { PresetDraft } from "../components/presets/types";
import { supabase } from "../lib/supabase";

function toMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function PresetsPage() {
  const [drafts, setDrafts] = useState<PresetDraft[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    listPresets(supabase)
      .then((rows) => {
        if (cancelled) return;
        setDrafts(
          rows.map((row) => ({ localId: row.id, id: row.id, name: row.name, urls: row.urls })),
        );
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setLoadError(toMessage(error, "プリセットの取得に失敗しました"));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const updateDraft = (localId: string, patch: Partial<PresetDraft>) => {
    setDrafts((prev) => prev?.map((d) => (d.localId === localId ? { ...d, ...patch } : d)) ?? prev);
  };

  const handleAddPreset = () => {
    setDrafts((prev) => [
      ...(prev ?? []),
      { localId: crypto.randomUUID(), id: null, name: "", urls: [] },
    ]);
  };

  const handleDelete = async (draft: PresetDraft) => {
    if (draft.id) {
      try {
        await deletePreset(supabase, draft.id);
      } catch (error) {
        setFieldErrors((prev) => ({
          ...prev,
          [draft.localId]: toMessage(error, "削除に失敗しました"),
        }));
        return;
      }
    }
    setDrafts((prev) => prev?.filter((d) => d.localId !== draft.localId) ?? prev);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[draft.localId];
      return next;
    });
  };

  const handleSaveAll = async () => {
    if (!drafts) return;
    setSaving(true);
    setSaveError(null);
    const nextErrors: Record<string, string> = {};

    for (const draft of drafts) {
      const parsed = presetInputSchema.safeParse({ name: draft.name, urls: draft.urls });
      if (!parsed.success) {
        nextErrors[draft.localId] = parsed.error.issues[0]?.message ?? "入力内容を確認してください";
        continue;
      }
      try {
        if (draft.id) {
          await updatePreset(supabase, draft.id, parsed.data);
        } else {
          const created = await createPreset(supabase, parsed.data);
          updateDraft(draft.localId, { id: created.id });
        }
      } catch (error) {
        nextErrors[draft.localId] = toMessage(error, "保存に失敗しました");
      }
    }

    setFieldErrors(nextErrors);
    setSaving(false);
    if (Object.keys(nextErrors).length > 0) {
      setSaveError("保存できなかったプリセットがあります。内容を確認してください。");
    }
  };

  if (loadError) {
    return (
      <p role="alert" className="text-sm text-danger">
        {loadError}
      </p>
    );
  }

  if (!drafts) {
    return <p className="text-sm text-muted">読み込み中...</p>;
  }

  return (
    <div className="flex flex-col gap-5">
      {drafts.map((draft) => (
        <PresetCard
          key={draft.localId}
          name={draft.name}
          urls={draft.urls}
          error={fieldErrors[draft.localId] ?? null}
          onNameChange={(name) => updateDraft(draft.localId, { name })}
          onAddUrl={(url) => updateDraft(draft.localId, { urls: [...draft.urls, url] })}
          onRemoveUrl={(index) =>
            updateDraft(draft.localId, { urls: draft.urls.filter((_, i) => i !== index) })
          }
          onDelete={() => handleDelete(draft)}
        />
      ))}

      {saveError ? (
        <p role="alert" className="text-sm text-danger">
          {saveError}
        </p>
      ) : null}

      <div className="flex items-center gap-6">
        <button
          type="button"
          onClick={handleAddPreset}
          className="flex items-center gap-1.5 text-sm font-medium text-ink"
        >
          <Plus size={16} aria-hidden="true" />
          新しいプリセット
        </button>
        <button
          type="button"
          onClick={handleSaveAll}
          disabled={saving}
          className="ml-auto flex h-10 w-2/5 items-center justify-center gap-2 rounded-lg bg-brand px-4 text-sm font-bold text-white disabled:opacity-60"
        >
          {saving ? (
            <Loader2 size={16} aria-hidden="true" className="animate-spin" />
          ) : (
            <Check size={16} aria-hidden="true" />
          )}
          変更を保存
        </button>
      </div>
    </div>
  );
}
