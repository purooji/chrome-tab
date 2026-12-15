import { z } from "zod";

const ALLOWED_URL_PROTOCOLS = new Set(["http:", "https:"]);

const tabUrlSchema = z
  .string()
  .url("有効なURLを入力してください")
  .refine(
    (value) => {
      try {
        return ALLOWED_URL_PROTOCOLS.has(new URL(value).protocol);
      } catch {
        return false;
      }
    },
    { message: "http または https で始まるURLを入力してください" },
  );

export const presetInputSchema = z.object({
  name: z.string().min(1, "名前を入力してください"),
  urls: z.array(tabUrlSchema).min(1, "URLを1件以上登録してください"),
});

export type PresetInput = z.infer<typeof presetInputSchema>;

export type PresetRow = {
  id: string;
  user_id: string;
  name: string;
  urls: string[];
  created_at: string;
  updated_at: string;
};
