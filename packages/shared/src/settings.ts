import { z } from "zod";

// 一般設定（#72）。設定はWebの設定ページで変え、拡張機能の中（chrome.storage）に保存する。
// Webと拡張機能のやりとりは、おすすめプリセットと同じ externally_connectable のメッセージを使う。

/** 「見ていないタブ」とみなすまでの日数として選べる値 */
export const UNUSED_TAB_DAY_OPTIONS = [3, 7, 14, 30] as const;

/** 何日表示していなければ「見ていないタブ」とみなすか（はじめの値） */
export const DEFAULT_UNUSED_TAB_DAYS = 7;

export const extensionSettingsSchema = z.object({
  unusedTabDays: z.number().int().min(1).max(365),
});

export type ExtensionSettings = z.infer<typeof extensionSettingsSchema>;

export const DEFAULT_EXTENSION_SETTINGS: ExtensionSettings = {
  unusedTabDays: DEFAULT_UNUSED_TAB_DAYS,
};

/** 保存された値を読む。壊れている・古い形のときは、はじめの値で埋める */
export function parseExtensionSettings(value: unknown): ExtensionSettings {
  const parsed = extensionSettingsSchema.partial().safeParse(value);
  return { ...DEFAULT_EXTENSION_SETTINGS, ...(parsed.success ? parsed.data : {}) };
}

export const getSettingsRequestSchema = z.object({
  type: z.literal("get-settings"),
});

export const updateSettingsRequestSchema = z.object({
  type: z.literal("update-settings"),
  /** 変える項目だけを送る */
  settings: extensionSettingsSchema.partial(),
});

export type GetSettingsRequest = z.infer<typeof getSettingsRequestSchema>;
export type UpdateSettingsRequest = z.infer<typeof updateSettingsRequestSchema>;

/** 読む・変える、どちらも保存後の設定をまるごと返す */
export const settingsResponseSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), settings: extensionSettingsSchema }),
  z.object({ ok: z.literal(false), error: z.string() }),
]);

export type SettingsResponse = z.infer<typeof settingsResponseSchema>;
