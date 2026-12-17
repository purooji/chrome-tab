import { type PresetSummary, presetSummarySchema } from "@tab-tidy/shared";
import { requireSupabase } from "./supabase";

export async function fetchPresets(): Promise<PresetSummary[]> {
  const { data, error } = await requireSupabase()
    .from("presets")
    .select("id, name, urls")
    .order("created_at", { ascending: true });

  if (error) {
    throw error;
  }

  return (data ?? []).flatMap((row: unknown) => {
    const parsed = presetSummarySchema.safeParse(row);
    if (!parsed.success) {
      console.warn("形式が不正なプリセットを除外しました。", parsed.error);
      return [];
    }
    return [parsed.data];
  });
}
