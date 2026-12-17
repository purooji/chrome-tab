import { requireSupabase } from "./supabase";

export type PresetRow = {
  id: string;
  name: string;
  urls: string[];
};

function isPresetRow(value: unknown): value is PresetRow {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.name === "string" &&
    Array.isArray(row.urls) &&
    row.urls.every((url) => typeof url === "string")
  );
}

export async function fetchPresets(): Promise<PresetRow[]> {
  const { data, error } = await requireSupabase()
    .from("presets")
    .select("id, name, urls")
    .order("created_at", { ascending: true });

  if (error) {
    throw error;
  }

  return (data ?? []).filter(isPresetRow);
}
