import {
  type BrowserTab,
  type ClosedTab,
  DEFAULT_UNUSED_TAB_DAYS,
  usableFaviconUrl,
} from "@tab-tidy/shared";
import { useEffect, useSyncExternalStore } from "react";
import {
  activateBrowserTab,
  closeBrowserTabs,
  fetchOpenTabs,
  reopenBrowserTabs,
  sortBrowserTabs,
  updateExtensionSettings,
} from "../../lib/extension";
import type { OpenTab } from "./types";

// タブの整理の状態。サイドバーの件数とページで同じ状態を見るため、ここにまとめて持つ。
// タブは拡張機能から受け取る（このページを開いているウィンドウのタブ。このページ自身は除く）。
// ほかのタブで開いたり閉じたりしたあとに戻ってきたら、読み直す。

export type OrganizeStatus = "loading" | "ready" | "unavailable" | "error";

export type OrganizeState = {
  status: OrganizeStatus;
  tabs: OpenTab[];
  /** 「見ていないタブ」とみなす日数（一般設定） */
  unusedTabDays: number;
  /** タブを読み込んだ時刻。「○日見ていない」などはこの時刻から数える */
  loadedAt: number;
  protectedTabIds: ReadonlySet<string>;
  /** いつも守るサイト（拡張機能に保存する。#85） */
  protectedSites: string[];
  /** 「直前の整理を元に戻す」で開き直すタブ。無いときは null */
  undoTabs: ClosedTab[] | null;
};

let state: OrganizeState = {
  status: "loading",
  tabs: [],
  unusedTabDays: DEFAULT_UNUSED_TAB_DAYS,
  loadedAt: Date.now(),
  protectedTabIds: new Set(),
  protectedSites: [],
  undoTabs: null,
};

const listeners = new Set<() => void>();

function setState(next: Partial<OrganizeState>) {
  state = { ...state, ...next };
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 拡張機能のタブを、ページで使う形にする（IDは文字列で持つ） */
export function toOpenTab(tab: BrowserTab, now: number): OpenTab {
  return {
    id: String(tab.id),
    title: tab.title,
    url: tab.url,
    // 最後に見た時刻が分からないタブは、今見たことにする（見ていないタブに入れない）
    lastViewedAt: tab.lastAccessed ?? now,
    pinned: tab.pinned,
    favIconUrl: usableFaviconUrl(tab.favIconUrl),
  };
}

// 読み込みが重なったときに、古い結果で上書きしないための番号
let loadCount = 0;

async function load() {
  const current = ++loadCount;
  try {
    const result = await fetchOpenTabs();
    if (current !== loadCount) return;
    if (!result) {
      setState({ status: "unavailable", tabs: [] });
      return;
    }
    const now = Date.now();
    const ids = new Set(result.tabs.map((tab) => String(tab.id)));
    setState({
      status: "ready",
      tabs: result.tabs.map((tab) => toOpenTab(tab, now)),
      unusedTabDays: result.unusedTabDays,
      protectedSites: result.protectedSites,
      loadedAt: now,
      // 閉じられたタブの「守る」は外す
      protectedTabIds: new Set([...state.protectedTabIds].filter((id) => ids.has(id))),
    });
  } catch (error) {
    if (current !== loadCount) return;
    console.error(error);
    setState({ status: "error" });
  }
}

// 見ている画面（サイドバー・ページ）の数。1つ以上あれば、ページに戻ってきたときに読み直す
let watchers = 0;

function reloadWhenVisible() {
  if (document.visibilityState === "visible") {
    void load();
  }
}

function watch() {
  watchers++;
  if (watchers === 1) {
    void load();
    document.addEventListener("visibilitychange", reloadWhenVisible);
    window.addEventListener("focus", reloadWhenVisible);
  }
  return () => {
    watchers--;
    if (watchers === 0) {
      document.removeEventListener("visibilitychange", reloadWhenVisible);
      window.removeEventListener("focus", reloadWhenVisible);
    }
  };
}

/** タブの整理の状態。使っている間は、拡張機能からタブを読み込み、ページに戻るたびに読み直す */
export function useOrganizeState(): OrganizeState {
  useEffect(watch, []);
  return useSyncExternalStore(subscribe, () => state);
}

/** 画面には先に出し、保存できなかったら元に戻して投げる */
async function saveProtectedSites(next: string[]): Promise<void> {
  const before = state.protectedSites;
  setState({ protectedSites: next });
  try {
    const saved = await updateExtensionSettings({ protectedSites: next });
    setState({ protectedSites: saved.protectedSites });
  } catch (error) {
    setState({ protectedSites: before });
    throw error;
  }
}

/**
 * 閉じるタブを、拡張機能に送る形にする。ページのタブID（文字列）は拡張機能のタブID（数値）に戻し、
 * 一覧で見たときのURLを付ける（ページが変わったタブを、拡張機能が閉じないでおけるように。#88）
 */
function toCloseTargets(ids: readonly string[]): { id: number; url: string }[] {
  const wanted = new Set(ids);
  return state.tabs
    .filter((tab) => wanted.has(tab.id))
    .map((tab) => ({ id: Number(tab.id), url: tab.url }))
    .filter((target) => Number.isInteger(target.id));
}

/** 閉じた結果。closed は閉じた数、skipped はページが変わっていたので閉じなかった数 */
export type CloseTabsOutcome = { closed: number; skipped: number };

export const organizeActions = {
  reload: load,

  /** タブを閉じる。閉じたタブを「元に戻す」用に覚えておく。閉じた数と、閉じなかった数を返す */
  async closeTabs(ids: readonly string[]): Promise<CloseTabsOutcome> {
    const targets = toCloseTargets(ids);
    if (targets.length === 0) return { closed: 0, skipped: 0 };
    try {
      const { closed, skipped } = await closeBrowserTabs(targets);
      setState({ undoTabs: closed.length ? closed : state.undoTabs });
      return { closed: closed.length, skipped };
    } finally {
      await load();
    }
  },

  /**
   * 似たタブ（同じサイト）を隣り合うように並べ替える。並べ替えは元に戻せない。
   * 「直前の整理を元に戻す」で、並べ替えより前に閉じたタブが開き直されないよう、覚えていたタブは忘れる
   */
  async sortSimilarTabs(): Promise<void> {
    try {
      await sortBrowserTabs();
      setState({ undoTabs: null });
    } finally {
      await load();
    }
  },

  /** 直前に閉じたタブを開き直す。開き直した数を返す */
  async undo(): Promise<number> {
    const tabs = state.undoTabs;
    if (!tabs) return 0;
    try {
      await reopenBrowserTabs(tabs);
      setState({ undoTabs: null });
      return tabs.length;
    } finally {
      await load();
    }
  },

  /** タブに切り替える */
  async openTab(id: string): Promise<void> {
    await activateBrowserTab(Number(id));
  },

  toggleProtectTab(id: string) {
    const next = new Set(state.protectedTabIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setState({ protectedTabIds: next });
  },

  /** いつも守るサイトに足して、拡張機能に保存する */
  async addProtectedSite(host: string): Promise<void> {
    if (state.protectedSites.includes(host)) return;
    await saveProtectedSites([...state.protectedSites, host]);
  },

  /** いつも守るサイトから外して、拡張機能に保存する */
  async removeProtectedSite(host: string): Promise<void> {
    await saveProtectedSites(state.protectedSites.filter((site) => site !== host));
  },
};
