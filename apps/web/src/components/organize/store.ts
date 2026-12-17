import { useSyncExternalStore } from "react";
import { mockProtectedSites, mockTabs } from "../../mocks/organize";
import { hostOf } from "../presets/site";
import type { OpenTab } from "./types";

// タブの整理の状態。サイドバーの件数とページで同じ状態を見るため、ここにまとめて持つ。
// 今は仮のタブ（mocks/organize.ts）を使う。実際のブラウザのタブとつなぐときは、ここを拡張機能とのやり取りに置き換える。

export type OrganizeState = {
  tabs: OpenTab[];
  protectedTabIds: ReadonlySet<string>;
  protectedSites: string[];
  /** 「直前の整理を元に戻す」で戻す先。無いときは null */
  undoTabs: OpenTab[] | null;
};

let state: OrganizeState = {
  tabs: mockTabs,
  protectedTabIds: new Set(),
  protectedSites: mockProtectedSites,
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

export function useOrganizeState(): OrganizeState {
  return useSyncExternalStore(subscribe, () => state);
}

export const organizeActions = {
  /** タブを閉じる。閉じる前の状態を「元に戻す」用に覚えておく */
  closeTabs(ids: readonly string[]) {
    const closing = new Set(ids);
    setState({ undoTabs: state.tabs, tabs: state.tabs.filter((tab) => !closing.has(tab.id)) });
  },

  /** 似たタブ（同じサイト）を隣り合うように並べ替える */
  sortSimilarTabs() {
    // 最初に出てきた順にサイトを並べ、同じサイトのタブを隣り合わせにする（sort は同じ値の順番を保つ）
    const order: string[] = [];
    for (const tab of state.tabs) {
      const host = hostOf(tab.url);
      if (!order.includes(host)) order.push(host);
    }
    const sorted = [...state.tabs].sort(
      (a, b) => order.indexOf(hostOf(a.url)) - order.indexOf(hostOf(b.url)),
    );
    setState({ undoTabs: state.tabs, tabs: sorted });
  },

  /** 直前の整理（閉じる・並べ替え）を元に戻す */
  undo() {
    if (state.undoTabs) {
      setState({ tabs: state.undoTabs, undoTabs: null });
    }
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

  addProtectedSite(host: string) {
    if (!state.protectedSites.includes(host)) {
      setState({ protectedSites: [...state.protectedSites, host] });
    }
  },

  removeProtectedSite(host: string) {
    setState({ protectedSites: state.protectedSites.filter((site) => site !== host) });
  },
};
