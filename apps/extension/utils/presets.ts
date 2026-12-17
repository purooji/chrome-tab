import { type PresetSummary, presetSummarySchema } from "@tab-tidy/shared";
import { requireSupabase } from "./supabase";

export async function fetchPresets(): Promise<PresetSummary[]> {
  const { data, error } = await requireSupabase()
    .from("presets")
    .select("id, name, urls")
    // Webで決めた表示順（同じ値なら作成の古い順、それも同じならid順）。packages/shared の listPresets と揃える
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });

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
