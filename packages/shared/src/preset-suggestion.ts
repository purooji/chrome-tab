import { z } from "zod";
import {
  activateTabRequestSchema,
  closeTabsRequestSchema,
  getOpenTabsRequestSchema,
  reopenTabsRequestSchema,
  sortSimilarTabsRequestSchema,
} from "./organize";
import { getSettingsRequestSchema, updateSettingsRequestSchema } from "./settings";

// プリセット提案（#43）と、Webアプリ ↔ 拡張機能のメッセージ（#44）。
// 利用ログは拡張機能のIndexedDBにしか無いため、Webアプリの設定ページは
// chrome.runtime.sendMessage(拡張機能ID, ...)（manifest の externally_connectable）で候補を受け取る。

export const presetSuggestionSchema = z.object({
  /** groupKey を並べた安定したID（却下した候補の保存に使う） */
  id: z.string(),
  /** 初期の名前（ドメインを「 + 」でつなげたもの） */
  name: z.string(),
  groupKeys: z.array(z.string()),
  /** 各 groupKey の代表URL */
  urls: z.array(z.string()),
  /** 一緒に開かれたセッションの数 */
  support: z.number(),
  /** 最後に一緒に開かれた時刻（epoch ms） */
  lastSeenAt: z.number(),
});

export type PresetSuggestion = z.infer<typeof presetSuggestionSchema>;

export const MAX_PRESET_SUGGESTIONS = 10;

export const getPresetSuggestionsRequestSchema = z.object({
  type: z.literal("get-preset-suggestions"),
  /** 登録済みのプリセット。これと重なる候補は除外される */
  existingPresets: z.array(z.object({ urls: z.array(z.string()) })),
  limit: z.number().int().min(1).max(MAX_PRESET_SUGGESTIONS).optional(),
});

export const dismissPresetSuggestionRequestSchema = z.object({
  type: z.literal("dismiss-preset-suggestion"),
  id: z.string().min(1),
});

/** Webアプリから拡張機能へのメッセージ（おすすめプリセット・一般設定・タブの整理） */
export const externalRequestSchema = z.discriminatedUnion("type", [
  getPresetSuggestionsRequestSchema,
  dismissPresetSuggestionRequestSchema,
  getSettingsRequestSchema,
  updateSettingsRequestSchema,
  getOpenTabsRequestSchema,
  closeTabsRequestSchema,
  reopenTabsRequestSchema,
  sortSimilarTabsRequestSchema,
  activateTabRequestSchema,
]);

export type GetPresetSuggestionsRequest = z.infer<typeof getPresetSuggestionsRequestSchema>;
export type DismissPresetSuggestionRequest = z.infer<typeof dismissPresetSuggestionRequestSchema>;
export type ExternalRequest = z.infer<typeof externalRequestSchema>;

const errorResponseSchema = z.object({ ok: z.literal(false), error: z.string() });

export const getPresetSuggestionsResponseSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), suggestions: z.array(presetSuggestionSchema) }),
  errorResponseSchema,
]);

export const dismissPresetSuggestionResponseSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true) }),
  errorResponseSchema,
]);

export type GetPresetSuggestionsResponse = z.infer<typeof getPresetSuggestionsResponseSchema>;
export type DismissPresetSuggestionResponse = z.infer<typeof dismissPresetSuggestionResponseSchema>;

/**
 * ダッシュボードの「提案を見る」から Web のプリセット一覧を開くときに付けるクエリ（#9）。
 * これが付いているときは、たたんであっても「おすすめプリセット」を開いた状態で出す。
 * 例：http://localhost:5173/?suggestions=open#presets
 */
export const OPEN_SUGGESTIONS_QUERY = "suggestions=open";

/** URL のクエリ（location.search）に OPEN_SUGGESTIONS_QUERY が付いているか */
export function isOpenSuggestionsRequested(search: string): boolean {
  const [key, value] = OPEN_SUGGESTIONS_QUERY.split("=");
  return new URLSearchParams(search).get(key ?? "") === value;
}
