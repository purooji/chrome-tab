import {
  type CloseTabsResponse,
  type DismissPresetSuggestionResponse,
  type ExternalRequest,
  externalRequestSchema,
  type GetPresetSuggestionsResponse,
  type OpenTabsResponse,
  type SettingsResponse,
  type TabActionResponse,
} from "@tab-tidy/shared";
import { browser } from "wxt/browser";
import {
  activateOpenTab,
  closeOpenTabs,
  listOpenTabs,
  type OrganizeTabsApi,
  type RequesterTab,
  reopenClosedTabs,
  sortOpenTabs,
} from "./organize-tabs";
import { dismissSuggestion, loadPresetSuggestions } from "./preset-suggestion-store";
import { loadSettings, saveSettings } from "./settings-store";
import type { UsageLogDb } from "./usage-log/db";
import { withViewTimes } from "./view-time";
import { isWebAppOrigin } from "./web-app-origins";

type ExternalSender = { origin?: string; url?: string; tab?: { id?: number; windowId?: number } };

type ExternalResponse =
  | GetPresetSuggestionsResponse
  | DismissPresetSuggestionResponse
  | SettingsResponse
  | OpenTabsResponse
  | CloseTabsResponse
  | TabActionResponse;

type TabRequest = Extract<
  ExternalRequest,
  {
    type: "get-open-tabs" | "close-tabs" | "reopen-tabs" | "sort-similar-tabs" | "activate-tab";
  }
>;

const TAB_REQUEST_TYPES: ReadonlySet<string> = new Set([
  "get-open-tabs",
  "close-tabs",
  "reopen-tabs",
  "sort-similar-tabs",
  "activate-tab",
]);

function isTabRequest(request: ExternalRequest): request is TabRequest {
  return TAB_REQUEST_TYPES.has(request.type);
}

/** タブの整理の頼みごとを処理する。失敗したときのメッセージは種類ごとに分ける */
async function handleTabRequest(
  request: TabRequest,
  requester: RequesterTab,
  api: OrganizeTabsApi,
): Promise<OpenTabsResponse | CloseTabsResponse | TabActionResponse> {
  switch (request.type) {
    case "get-open-tabs": {
      const [openTabs, { unusedTabDays, protectedSites, viewMinutes }] = await Promise.all([
        listOpenTabs(api, requester),
        loadSettings(),
      ]);
      // 最後に見た時刻は、一般設定の時間以上表示したときの時刻にする（#94）
      const tabs = await withViewTimes(browser, openTabs, viewMinutes);
      return { ok: true, tabs, unusedTabDays, protectedSites };
    }
    case "close-tabs":
      return { ok: true, closed: await closeOpenTabs(api, requester, request.tabIds) };
    case "reopen-tabs":
      await reopenClosedTabs(api, requester, request.tabs);
      return { ok: true };
    case "sort-similar-tabs": {
      // 一般設定の「同じサイトをグループにまとめる」（#92）
      const { groupSimilarTabs } = await loadSettings();
      await sortOpenTabs(api, requester, groupSimilarTabs);
      return { ok: true };
    }
    case "activate-tab":
      return (await activateOpenTab(api, requester, request.tabId))
        ? { ok: true }
        : { ok: false, error: "タブが見つかりませんでした" };
  }
}

const TAB_ERROR_MESSAGES: Record<TabRequest["type"], string> = {
  "get-open-tabs": "タブを読み込めませんでした",
  "close-tabs": "タブを閉じられませんでした",
  "reopen-tabs": "タブを開き直せませんでした",
  "sort-similar-tabs": "タブを並べ替えられませんでした",
  "activate-tab": "タブを開けませんでした",
};

function senderOrigin(sender: ExternalSender): string | undefined {
  if (sender.origin) {
    return sender.origin;
  }
  try {
    return sender.url ? new URL(sender.url).origin : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Webアプリ（設定ページ）からのメッセージ（runtime.onMessageExternal）を処理する。
 * 利用ログ自体は渡さず、計算済みの候補だけを返す。
 * 対象外のメッセージには undefined を返す（応答しない）。
 */
export function handleExternalMessage(
  message: unknown,
  sender: ExternalSender,
  db: UsageLogDb,
  tabsApi: OrganizeTabsApi = browser,
): Promise<ExternalResponse> | undefined {
  // externally_connectable で絞っているが、念のため送信元を確かめる
  if (!isWebAppOrigin(senderOrigin(sender))) {
    return undefined;
  }
  const parsed = externalRequestSchema.safeParse(message);
  if (!parsed.success) {
    return Promise.resolve({ ok: false, error: "リクエストの形式が不正です" });
  }
  const request = parsed.data;

  if (isTabRequest(request)) {
    const { id, windowId } = sender.tab ?? {};
    if (id === undefined || windowId === undefined) {
      return Promise.resolve({ ok: false, error: "設定ページのタブが分かりませんでした" });
    }
    return handleTabRequest(request, { id, windowId }, tabsApi).catch((error: unknown) => {
      console.error(TAB_ERROR_MESSAGES[request.type], error);
      return { ok: false as const, error: TAB_ERROR_MESSAGES[request.type] };
    });
  }

  if (request.type === "get-preset-suggestions") {
    return loadPresetSuggestions(db, request.existingPresets, request.limit).then(
      (suggestions) => ({ ok: true as const, suggestions }),
      (error: unknown) => {
        console.error("プリセットの提案を計算できませんでした。", error);
        return { ok: false as const, error: "おすすめを取得できませんでした" };
      },
    );
  }

  if (request.type === "get-settings" || request.type === "update-settings") {
    const task = request.type === "get-settings" ? loadSettings() : saveSettings(request.settings);
    return task.then(
      (settings) => ({ ok: true as const, settings }),
      (error: unknown) => {
        console.error("設定を読み書きできませんでした。", error);
        return { ok: false as const, error: "設定を保存できませんでした" };
      },
    );
  }

  return dismissSuggestion(request.id).then(
    () => ({ ok: true as const }),
    (error: unknown) => {
      console.error("おすすめを非表示にできませんでした。", error);
      return { ok: false as const, error: "おすすめを非表示にできませんでした" };
    },
  );
}
