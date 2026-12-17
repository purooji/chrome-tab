import type { SupabaseClient } from "@supabase/supabase-js";
import { type PresetInput, type PresetRow, presetInputSchema, presetRowSchema } from "./preset";

const PRESET_COLUMNS = "id, user_id, name, urls, created_at, updated_at";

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

export async function listPresets(client: SupabaseClient): Promise<PresetRow[]> {
  const { data, error } = await client
    .from("presets")
    .select(PRESET_COLUMNS)
    .order("created_at", { ascending: true });

  if (error) {
    throw error;
  }

  return presetRowSchema.array().parse(data ?? []);
}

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
