import { browser } from "wxt/browser";
import { z } from "zod";
import { partitionPresetUrls } from "./preset-urls";

export const openPresetMessageSchema = z.object({
  type: z.literal("open-preset"),
  name: z.string(),
  urls: z.array(z.string()),
});

export type OpenPresetMessage = z.infer<typeof openPresetMessageSchema>;

export type OpenPresetResult = { ok: true } | { ok: false; error: string };

// テストでモックできるよう、使うAPIだけを受け取る
export type OpenPresetApi = {
  windows: Pick<typeof browser.windows, "create">;
  tabs: Pick<typeof browser.tabs, "group">;
  tabGroups: Pick<typeof browser.tabGroups, "update">;
};

// プリセットのURLを新しいウィンドウで開き、プリセット名のタブグループにまとめる。
// ポップアップを閉じないよう非フォーカスで作成し、フォーカス移動は呼び出し側に任せる。
export async function openPresetInNewWindow(
  api: OpenPresetApi,
  preset: { name: string; urls: readonly string[] },
): Promise<{ windowId: number }> {
  const { openable } = partitionPresetUrls(preset.urls);
  if (openable.length === 0) {
    throw new Error("開けるURLがありません");
  }

  const createdWindow = await api.windows.create({ url: openable, focused: false });
  const windowId = createdWindow?.id;
  const tabIds = (createdWindow?.tabs ?? [])
    .map((tab) => tab.id)
    .filter((id): id is number => id !== undefined);
  if (windowId === undefined || tabIds.length === 0) {
    throw new Error("ウィンドウを作成できませんでした");
  }

  const groupId = await api.tabs.group({
    tabIds: tabIds as [number, ...number[]],
    createProperties: { windowId },
  });
  await api.tabGroups.update(groupId, { title: preset.name });

  return { windowId };
}

// ポップアップから呼ぶ。実処理は（ポップアップが閉じても中断されない）Backgroundで行う。
export async function requestOpenPreset(preset: {
  name: string;
  urls: string[];
}): Promise<OpenPresetResult> {
  const message: OpenPresetMessage = { type: "open-preset", ...preset };
  const result = (await browser.runtime.sendMessage(message)) as OpenPresetResult | undefined;
  return result ?? { ok: false, error: "拡張機能のバックグラウンドから応答がありませんでした" };
}
