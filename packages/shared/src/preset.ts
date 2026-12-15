import { z } from "zod";

export const presetInputSchema = z.object({
  name: z.string().min(1, "名前を入力してください"),
  urls: z
    .array(z.string().url("有効なURLを入力してください"))
    .min(1, "URLを1件以上登録してください"),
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
