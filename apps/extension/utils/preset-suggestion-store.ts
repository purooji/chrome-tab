import { browser } from "wxt/browser";
import { type PresetSuggestion, suggestPresets } from "./preset-suggestions";
import type { UsageLogDb } from "./usage-log/db";

// ポップアップに出すプリセット提案の読み込みと、「表示しない」にした候補の保存（#44）。

export const DISMISSED_SUGGESTIONS_KEY = "dismissedPresetSuggestions";
/** 却下した候補のIDを保存する上限。古いものから捨てる */
const MAX_DISMISSED = 200;

export async function getDismissedSuggestionIds(): Promise<string[]> {
  const stored = await browser.storage.local.get(DISMISSED_SUGGESTIONS_KEY);
  const ids = stored[DISMISSED_SUGGESTIONS_KEY];
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
}

export async function dismissSuggestion(id: string): Promise<void> {
  const ids = (await getDismissedSuggestionIds()).filter((existing) => existing !== id);
  ids.push(id);
  await browser.storage.local.set({ [DISMISSED_SUGGESTIONS_KEY]: ids.slice(-MAX_DISMISSED) });
}

/**
 * 利用ログから候補を計算し、却下済みを除いて上位 limit 件を返す。
 * ログが少なく候補が無ければ空配列（ポップアップには何も出さない）。
 */
export async function loadPresetSuggestions(
  db: UsageLogDb,
  existingPresets: readonly { urls: readonly string[] }[],
  limit = 3,
): Promise<PresetSuggestion[]> {
  const [events, dismissed] = await Promise.all([
    db.tabEvents.toArray(),
    getDismissedSuggestionIds(),
  ]);
  const dismissedIds = new Set(dismissed);
  // 却下済みを除いたあとでも limit 件そろうよう、多めに計算する
  return suggestPresets(events, existingPresets, { limit: limit + dismissedIds.size })
    .filter((suggestion) => !dismissedIds.has(suggestion.id))
    .slice(0, limit);
}
