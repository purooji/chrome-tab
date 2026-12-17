import {
  type DismissPresetSuggestionRequest,
  dismissPresetSuggestionResponseSchema,
  type ExtensionSettings,
  type GetPresetSuggestionsRequest,
  type GetSettingsRequest,
  getPresetSuggestionsResponseSchema,
  type PresetSuggestion,
  settingsResponseSchema,
  type UpdateSettingsRequest,
} from "@tab-tidy/shared";

// 拡張機能（Tab Tidy）とのやり取り。利用ログは拡張機能のIndexedDBにしか無いため、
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
