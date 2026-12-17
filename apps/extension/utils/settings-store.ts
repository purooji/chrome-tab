import { type ExtensionSettings, parseExtensionSettings } from "@tab-tidy/shared";
import { browser } from "wxt/browser";

// 一般設定（#72）を拡張機能の中（chrome.storage.local）に保存する。
// Webの設定ページから変え（external-messages.ts）、ポップアップ・サイドパネルが読む。

const STORAGE_KEY = "settings";

export async function loadSettings(): Promise<ExtensionSettings> {
  const stored = await browser.storage.local.get(STORAGE_KEY);
  return parseExtensionSettings(stored[STORAGE_KEY]);
}

/** 変える項目だけを受け取り、保存後の設定をまるごと返す */
export async function saveSettings(patch: Partial<ExtensionSettings>): Promise<ExtensionSettings> {
  const next = parseExtensionSettings({ ...(await loadSettings()), ...patch });
  await browser.storage.local.set({ [STORAGE_KEY]: next });
  return next;
}
