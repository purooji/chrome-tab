import {
  type ActivateTabRequest,
  type BrowserTab,
  type ClosedTab,
  type CloseTabsRequest,
  closeTabsResponseSchema,
  type DismissPresetSuggestionRequest,
  dismissPresetSuggestionResponseSchema,
  type ExtensionSettings,
  type GetOpenTabsRequest,
  type GetPresetSuggestionsRequest,
  type GetSettingsRequest,
  getPresetSuggestionsResponseSchema,
  openTabsResponseSchema,
  type PresetSuggestion,
  type ReopenTabsRequest,
  type SortSimilarTabsRequest,
  settingsResponseSchema,
  tabActionResponseSchema,
  type UpdateSettingsRequest,
} from "@tab-tidy/shared";

// 拡張機能（Protab）とのやり取り。利用ログは拡張機能のIndexedDBにしか無いため、
// manifest の externally_connectable で許可されたこのページから chrome.runtime.sendMessage で問い合わせる。

/** 開発用の固定ID（wxt.config.ts の key から決まる）。本番は VITE_EXTENSION_ID で上書きする */
const DEFAULT_EXTENSION_ID = "jddhkadomjaibjoehadkemlcjdignpoj";

type ChromeRuntime = {
  sendMessage: (
    extensionId: string,
    message: unknown,
    callback: (response: unknown) => void,
  ) => void;
  lastError?: { message?: string };
};

type ChromeGlobal = { runtime?: ChromeRuntime };

function getRuntime(): ChromeRuntime | null {
  // 拡張機能が externally_connectable でこのページを許可しているときだけ chrome.runtime.sendMessage がある
  const chrome = (globalThis as { chrome?: ChromeGlobal }).chrome;
  return typeof chrome?.runtime?.sendMessage === "function" ? chrome.runtime : null;
}

/** 拡張機能に送って応答を受け取る。拡張機能が無い・応答しないときは null */
function send(message: unknown, extensionId: string): Promise<unknown | null> {
  const runtime = getRuntime();
  if (!runtime) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      runtime.sendMessage(extensionId, message, (response) => {
        // 拡張機能が入っていないと lastError が設定される。読まないとコンソールに警告が出る
        resolve(runtime.lastError ? null : (response ?? null));
      });
    } catch {
      resolve(null);
    }
  });
}

function extensionId(): string {
  return import.meta.env.VITE_EXTENSION_ID || DEFAULT_EXTENSION_ID;
}

/**
 * 利用ログから計算したおすすめプリセットを拡張機能から受け取る。
 * 拡張機能が入っていない（Chrome以外のブラウザを含む）ときは null。
 */
export async function fetchPresetSuggestions(
  existingPresets: GetPresetSuggestionsRequest["existingPresets"],
  limit = 3,
): Promise<PresetSuggestion[] | null> {
  const request: GetPresetSuggestionsRequest = {
    type: "get-preset-suggestions",
    existingPresets,
    limit,
  };
  const response = await send(request, extensionId());
  if (response === null) {
    return null;
  }
  const parsed = getPresetSuggestionsResponseSchema.safeParse(response);
  if (!parsed.success) {
    throw new Error("拡張機能からの応答の形式が不正です");
  }
  if (!parsed.data.ok) {
    throw new Error(parsed.data.error);
  }
  return parsed.data.suggestions;
}

/** おすすめを「表示しない」にする（拡張機能側に保存される） */
export async function dismissPresetSuggestion(id: string): Promise<void> {
  const request: DismissPresetSuggestionRequest = { type: "dismiss-preset-suggestion", id };
  const response = await send(request, extensionId());
  const parsed = dismissPresetSuggestionResponseSchema.safeParse(response);
  if (!parsed.success) {
    throw new Error("拡張機能に接続できませんでした");
  }
  if (!parsed.data.ok) {
    throw new Error(parsed.data.error);
  }
}

/**
 * 拡張機能に保存されている一般設定を読む。
 * 拡張機能が入っていない（Chrome以外のブラウザを含む）ときは null。
 */
export async function fetchExtensionSettings(): Promise<ExtensionSettings | null> {
  const request: GetSettingsRequest = { type: "get-settings" };
  const response = await send(request, extensionId());
  if (response === null) {
    return null;
  }
  const parsed = settingsResponseSchema.safeParse(response);
  if (!parsed.success) {
    throw new Error("拡張機能からの応答の形式が不正です");
  }
  if (!parsed.data.ok) {
    throw new Error(parsed.data.error);
  }
  return parsed.data.settings;
}

/** 一般設定を変える（拡張機能側に保存される）。保存後の設定を返す */
export async function updateExtensionSettings(
  settings: UpdateSettingsRequest["settings"],
): Promise<ExtensionSettings> {
  const request: UpdateSettingsRequest = { type: "update-settings", settings };
  const response = await send(request, extensionId());
  const parsed = settingsResponseSchema.safeParse(response);
  if (!parsed.success) {
    throw new Error("拡張機能に接続できませんでした");
  }
  if (!parsed.data.ok) {
    throw new Error(parsed.data.error);
  }
  return parsed.data.settings;
}

/** 応答を確かめて、成功ならその中身を返す。接続できない・失敗したときは投げる */
type ResponseSchema<T> = {
  safeParse: (value: unknown) => { success: true; data: T } | { success: false };
};

async function request<T extends { ok: boolean }>(
  message: unknown,
  schema: ResponseSchema<T>,
): Promise<Extract<T, { ok: true }>> {
  const response = await send(message, extensionId());
  const parsed = schema.safeParse(response);
  if (!parsed.success) {
    throw new Error("拡張機能に接続できませんでした");
  }
  const data = parsed.data as T & { error?: string };
  if (!data.ok) {
    throw new Error(data.error ?? "拡張機能でエラーが起きました");
  }
  return data as Extract<T, { ok: true }>;
}

/**
 * このページを開いているウィンドウのタブ（このページ自身は除く）と、「見ていないタブ」とみなす日数・いつも守るサイトを受け取る。
 * 拡張機能が入っていない（Chrome以外のブラウザを含む）ときは null。
 */
export async function fetchOpenTabs(): Promise<{
  tabs: BrowserTab[];
  unusedTabDays: number;
  protectedSites: string[];
} | null> {
  const message: GetOpenTabsRequest = { type: "get-open-tabs" };
  const response = await send(message, extensionId());
  if (response === null) {
    return null;
  }
  const parsed = openTabsResponseSchema.safeParse(response);
  if (!parsed.success) {
    throw new Error("拡張機能からの応答の形式が不正です");
  }
  if (!parsed.data.ok) {
    throw new Error(parsed.data.error);
  }
  const { tabs, unusedTabDays, protectedSites } = parsed.data;
  return { tabs, unusedTabDays, protectedSites };
}

export type CloseTabsResult = {
  /** 閉じたタブ（「元に戻す」で開き直すための情報） */
  closed: ClosedTab[];
  /** 一覧で見たときからページが変わっていたので、閉じなかったタブの数 */
  skipped: number;
};

/**
 * タブを閉じる。一覧で見たときのURLも送り、ページが変わったタブは閉じないでもらう（#88）。
 * 「元に戻す」で開き直すための情報と、閉じなかった数を返す
 */
export async function closeBrowserTabs(tabs: CloseTabsRequest["tabs"]): Promise<CloseTabsResult> {
  const message: CloseTabsRequest = { type: "close-tabs", tabs };
  const { closed, skipped } = await request(message, closeTabsResponseSchema);
  return { closed, skipped };
}

/** 閉じたタブを、元の位置に開き直す */
export async function reopenBrowserTabs(tabs: ClosedTab[]): Promise<void> {
  const message: ReopenTabsRequest = { type: "reopen-tabs", tabs };
  await request(message, tabActionResponseSchema);
}

/** 似たタブを隣り合わせに並べ替える（ポップアップの「整理する」と同じ） */
export async function sortBrowserTabs(): Promise<void> {
  const message: SortSimilarTabsRequest = { type: "sort-similar-tabs" };
  await request(message, tabActionResponseSchema);
}

/** タブに切り替える */
export async function activateBrowserTab(tabId: number): Promise<void> {
  const message: ActivateTabRequest = { type: "activate-tab", tabId };
  await request(message, tabActionResponseSchema);
}
