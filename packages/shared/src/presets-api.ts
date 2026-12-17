import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type PresetInput,
  type PresetRow,
  presetInputSchema,
  presetOrderSchema,
  presetRowSchema,
} from "./preset";

const PRESET_COLUMNS = "id, user_id, name, urls, sort_order, created_at, updated_at";

async function getCurrentUserId(client: SupabaseClient): Promise<string> {
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error || !user) {
    throw error ?? new Error("ログインが必要です");
  }
  return user.id;
}

/** ユーザーが決めた表示順（sort_order、同じ値なら作成の古い順、それも同じならid順）で返す */
export async function listPresets(client: SupabaseClient): Promise<PresetRow[]> {
  const { data, error } = await client
    .from("presets")
    .select(PRESET_COLUMNS)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });

  if (error) {
    throw error;
  }

  return presetRowSchema.array().parse(data ?? []);
}

/** 作ったプリセットは、そのユーザーの末尾に並ぶ（sort_order はDBのトリガーが最大値 + 1 にする） */
export async function createPreset(client: SupabaseClient, input: PresetInput): Promise<PresetRow> {
  const parsed = presetInputSchema.parse(input);
  const userId = await getCurrentUserId(client);

  const { data, error } = await client
    .from("presets")
    .insert({ user_id: userId, name: parsed.name, urls: parsed.urls })
    .select(PRESET_COLUMNS)
    .single();

  if (error || !data) {
    throw error ?? new Error("プリセットの作成に失敗しました");
  }

  return presetRowSchema.parse(data);
}

export async function updatePreset(
  client: SupabaseClient,
  id: string,
  input: PresetInput,
): Promise<PresetRow> {
  const parsed = presetInputSchema.parse(input);
  const userId = await getCurrentUserId(client);

  const { data, error } = await client
    .from("presets")
    .update({ name: parsed.name, urls: parsed.urls })
    .eq("id", id)
    .eq("user_id", userId)
    .select(PRESET_COLUMNS)
    .single();

  if (error || !data) {
    throw error ?? new Error("プリセットの更新に失敗しました");
  }

  return presetRowSchema.parse(data);
}

export async function deletePreset(client: SupabaseClient, id: string): Promise<void> {
  const userId = await getCurrentUserId(client);

  const { error, count } = await client
    .from("presets")
    .delete({ count: "exact" })
    .eq("id", id)
    .eq("user_id", userId);

  if (error) {
    throw error;
  }
  if (!count) {
    throw new Error("プリセットが見つかりませんでした");
  }
}

/** 並べ替えに使った一覧が古い（別の端末で追加・削除された）ときのエラー。一覧を取り直して再試行する */
export class StalePresetOrderError extends Error {
  constructor(options?: ErrorOptions) {
    super("プリセットの一覧が古くなっています。読み込み直してから並べ替えてください", options);
    this.name = "StalePresetOrderError";
  }
}

/**
 * プリセットの並び順をまとめて保存する。orderedIds の順に表示されるようになる。
 * orderedIds はログイン中のユーザーのプリセット全件の並びでなければならず、
 * 一部だけ・削除済みのIDを含む・他人のIDを含む場合は StalePresetOrderError になり、何も変わらない。
 * DBの関数 reorder_presets で1トランザクションで更新するので、途中で失敗して順番が壊れることはない。
 */
export async function reorderPresets(
  client: SupabaseClient,
  orderedIds: readonly string[],
): Promise<void> {
  const parsed = presetOrderSchema.parse(orderedIds);
  const { error } = await client.rpc("reorder_presets", { ordered_ids: parsed });
  if (error?.hint === "stale") {
    throw new StalePresetOrderError({ cause: error });
  }
  if (error) {
    throw error;
  }
}
