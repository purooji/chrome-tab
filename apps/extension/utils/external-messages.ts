import {
  type DismissPresetSuggestionResponse,
  externalRequestSchema,
  type GetPresetSuggestionsResponse,
} from "@tab-tidy/shared";
import { dismissSuggestion, loadPresetSuggestions } from "./preset-suggestion-store";
import type { UsageLogDb } from "./usage-log/db";
import { isWebAppOrigin } from "./web-app-origins";

type ExternalSender = { origin?: string; url?: string };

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
): Promise<GetPresetSuggestionsResponse | DismissPresetSuggestionResponse> | undefined {
  // externally_connectable で絞っているが、念のため送信元を確かめる
  if (!isWebAppOrigin(senderOrigin(sender))) {
    return undefined;
  }
  const parsed = externalRequestSchema.safeParse(message);
  if (!parsed.success) {
    return Promise.resolve({ ok: false, error: "リクエストの形式が不正です" });
  }
  const request = parsed.data;

  if (request.type === "get-preset-suggestions") {
    return loadPresetSuggestions(db, request.existingPresets, request.limit).then(
      (suggestions) => ({ ok: true as const, suggestions }),
      (error: unknown) => {
        console.error("プリセットの提案を計算できませんでした。", error);
        return { ok: false as const, error: "おすすめを取得できませんでした" };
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
