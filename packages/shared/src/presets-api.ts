import type { SupabaseClient } from "@supabase/supabase-js";
import { type PresetInput, type PresetRow, presetInputSchema } from "./preset";

const PRESET_COLUMNS = "id, user_id, name, urls, created_at, updated_at";

export async function listPresets(client: SupabaseClient): Promise<PresetRow[]> {
  const { data, error } = await client
    .from("presets")
    .select(PRESET_COLUMNS)
    .order("created_at", { ascending: true });

  if (error) {
    throw error;
  }

  return (data ?? []) as PresetRow[];
}

export async function createPreset(client: SupabaseClient, input: PresetInput): Promise<PresetRow> {
  const parsed = presetInputSchema.parse(input);

  const {
    data: { user },
    error: userError,
  } = await client.auth.getUser();
  if (userError || !user) {
    throw userError ?? new Error("ログインが必要です");
  }

  const { data, error } = await client
    .from("presets")
    .insert({ user_id: user.id, name: parsed.name, urls: parsed.urls })
    .select(PRESET_COLUMNS)
    .single();

  if (error || !data) {
    throw error ?? new Error("プリセットの作成に失敗しました");
  }

  return data as PresetRow;
}

export async function updatePreset(
  client: SupabaseClient,
  id: string,
  input: PresetInput,
): Promise<PresetRow> {
  const parsed = presetInputSchema.parse(input);

  const { data, error } = await client
    .from("presets")
    .update({ name: parsed.name, urls: parsed.urls })
    .eq("id", id)
    .select(PRESET_COLUMNS)
    .single();

  if (error || !data) {
    throw error ?? new Error("プリセットの更新に失敗しました");
  }

  return data as PresetRow;
}

export async function deletePreset(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from("presets").delete().eq("id", id);

  if (error) {
    throw error;
  }
}
