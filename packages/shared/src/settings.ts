import { z } from "zod";

// 一般設定（#72）。設定はWebの設定ページで変え、拡張機能の中（chrome.storage）に保存する。
// Webと拡張機能のやりとりは、おすすめプリセットと同じ externally_connectable のメッセージを使う。

/** 「見ていないタブ」とみなすまでの日数として選べる値 */
export const UNUSED_TAB_DAY_OPTIONS = [3, 7, 14, 30] as const;

/** 何日表示していなければ「見ていないタブ」とみなすか（はじめの値） */
export const DEFAULT_UNUSED_TAB_DAYS = 7;

/** 「見た」とみなす表示時間（分）として選べる値。0 は「すぐ」（Chromeの最後に表示した時刻をそのまま使う） */
export const VIEW_MINUTE_OPTIONS = [0, 1, 3, 5] as const;

/** 何分以上表示したら「見た」とみなすか（はじめの値。通り過ぎただけの表示は除き、少しだけ確かめたタブは入れる） */
export const DEFAULT_VIEW_MINUTES = 1;

/** 「いつも守るサイト」に入れられる数 */
export const MAX_PROTECTED_SITES = 100;

const unusedTabDaysSchema = z.number().int().min(1).max(365);

/** いつも守るサイト（ドメイン。www. は付けない）。ここのサイトのタブは、整理しても閉じない（#85） */
const protectedSitesSchema = z.array(z.string().min(1).max(253)).max(MAX_PROTECTED_SITES);

/** 何分以上表示したら「見た」とみなすか（#94） */
const viewMinutesSchema = z.number().int().min(0).max(60);

/** 似たタブを並べるとき、同じサイトのタブをタブグループにまとめるか（#92） */
const groupSimilarTabsSchema = z.boolean();

export const extensionSettingsSchema = z.object({
  unusedTabDays: unusedTabDaysSchema,
  // 守るサイトが無かったころの拡張機能の応答も読めるよう、無ければ空にする
  protectedSites: protectedSitesSchema.default([]),
  // この設定が無かったころの拡張機能の応答も読めるよう、無ければオフにする
  groupSimilarTabs: groupSimilarTabsSchema.default(false),
  // この設定が無かったころの拡張機能の応答も読めるよう、無ければはじめの値にする
  viewMinutes: viewMinutesSchema.default(DEFAULT_VIEW_MINUTES),
});

export type ExtensionSettings = z.infer<typeof extensionSettingsSchema>;

export const DEFAULT_EXTENSION_SETTINGS: ExtensionSettings = {
  unusedTabDays: DEFAULT_UNUSED_TAB_DAYS,
  protectedSites: [],
  groupSimilarTabs: false,
  viewMinutes: DEFAULT_VIEW_MINUTES,
};

/** 保存された値を読む。壊れている・古い形の項目は、その項目だけはじめの値にする */
export function parseExtensionSettings(value: unknown): ExtensionSettings {
  const stored =
    typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  const days = unusedTabDaysSchema.safeParse(stored.unusedTabDays);
  const sites = protectedSitesSchema.safeParse(stored.protectedSites);
  const group = groupSimilarTabsSchema.safeParse(stored.groupSimilarTabs);
  const view = viewMinutesSchema.safeParse(stored.viewMinutes);
  return {
    unusedTabDays: days.success ? days.data : DEFAULT_EXTENSION_SETTINGS.unusedTabDays,
    protectedSites: sites.success ? sites.data : DEFAULT_EXTENSION_SETTINGS.protectedSites,
    groupSimilarTabs: group.success ? group.data : DEFAULT_EXTENSION_SETTINGS.groupSimilarTabs,
    viewMinutes: view.success ? view.data : DEFAULT_EXTENSION_SETTINGS.viewMinutes,
  };
}

export const getSettingsRequestSchema = z.object({
  type: z.literal("get-settings"),
});

export const updateSettingsRequestSchema = z.object({
  type: z.literal("update-settings"),
  /** 変える項目だけを送る */
  settings: z.object({
    unusedTabDays: unusedTabDaysSchema.optional(),
    protectedSites: protectedSitesSchema.optional(),
    groupSimilarTabs: groupSimilarTabsSchema.optional(),
    viewMinutes: viewMinutesSchema.optional(),
  }),
});

export type GetSettingsRequest = z.infer<typeof getSettingsRequestSchema>;
export type UpdateSettingsRequest = z.infer<typeof updateSettingsRequestSchema>;

/** 読む・変える、どちらも保存後の設定をまるごと返す */
export const settingsResponseSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), settings: extensionSettingsSchema }),
  z.object({ ok: z.literal(false), error: z.string() }),
]);

export type SettingsResponse = z.infer<typeof settingsResponseSchema>;
