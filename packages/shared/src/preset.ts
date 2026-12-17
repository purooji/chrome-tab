import { z } from "zod";

const ALLOWED_URL_PROTOCOLS = new Set(["http:", "https:"]);

// タブとして開いてよいURLか（http/httpsのみ許可）。
// 入力検証（presetInputSchema）と拡張機能でタブを開く直前の選別で共用する。
export function isAllowedTabUrl(value: string): boolean {
  try {
    return ALLOWED_URL_PROTOCOLS.has(new URL(value).protocol);
  } catch {
    return false;
  }
}

const tabUrlSchema = z
  .string()
  .url("有効なURLを入力してください")
  .refine(isAllowedTabUrl, { message: "http または https で始まるURLを入力してください" });

export const presetInputSchema = z.object({
  name: z.string().min(1, "名前を入力してください"),
  urls: z.array(tabUrlSchema).min(1, "URLを1件以上登録してください"),
});

export type PresetInput = z.infer<typeof presetInputSchema>;

/** 並べ替え後のプリセットIDの並び。重複は許さない */
export const presetOrderSchema = z
  .array(z.string().uuid("プリセットのIDが不正です"))
  .refine((ids) => new Set(ids).size === ids.length, {
    message: "同じプリセットが2回含まれています",
  });

// Supabaseの presets テーブルの行。
// urls は保存済みデータに不正なURLが混ざっていてもプリセットごと捨てないよう、
// 文字列であることだけを検証し、開く直前に isAllowedTabUrl で選別する。
export const presetRowSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  name: z.string(),
  urls: z.array(z.string()),
  /** ユーザーが決めた表示順。小さい順に並べ、同じ値なら created_at の古い順、それも同じなら id 順（#56） */
  sort_order: z.number().int(),
  created_at: z.string(),
  updated_at: z.string(),
});

export type PresetRow = z.infer<typeof presetRowSchema>;

// 拡張機能のポップアップなど、一覧表示・オープンに必要な列だけを取得する場合のスキーマ
export const presetSummarySchema = presetRowSchema.pick({ id: true, name: true, urls: true });

export type PresetSummary = z.infer<typeof presetSummarySchema>;
