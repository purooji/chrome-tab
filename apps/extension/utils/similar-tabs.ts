import { normalizeUrl, toGroupKey } from "@tab-tidy/shared";
import type { browser } from "wxt/browser";

// 似たタブ（同じサイト = ホスト名）を隣り合わせ、タブの多いサイトから左に並べる（#7, #70）。
//
// - 似たタブの単位はホスト名（www. は除く。ポートは区別する）。github.com/purooji/... と
//   github.com/muds-.../... は同じ塊になる。塊の中では、パスの先頭1階層（リポジトリなど）が
//   同じタブ同士を隣に寄せる
// - 塊はタブの多い順に左から並べる。同じ数なら、元々左にあった塊を先にする。1枚だけのタブは
//   右側に元の順で残る
// - タブグループの中も同じ規則で並べる。グループの外のタブはグループの外の塊、グループの中の
//   タブは同じグループの中の塊として扱い、グループをまたいで寄せない（所属が変わるため）
// - タブグループ自体は動かさず、グループの外のタブを動かして並べる。グループは「左に何枚の
//   グループ外のタブがあったか」を保ちつつ、塊を分断しない位置（塊の切れ目）に来る。
//   グループ同士の順番は変わらない
// - ピン留めタブは動かさない（ピン留めより左には移動できないため）

/** chrome.tabGroups.TAB_GROUP_ID_NONE */
export const TAB_GROUP_ID_NONE = -1;

export type SortableTab = {
  id?: number;
  index: number;
  pinned: boolean;
  groupId: number;
  url?: string;
  pendingUrl?: string;
};

type IdentifiedTab = SortableTab & { id: number };

function tabUrl(tab: SortableTab): URL | null {
  const raw = tab.url || tab.pendingUrl;
  if (!raw) return null;
  try {
    return new URL(normalizeUrl(raw));
  } catch {
    return null;
  }
}

/** 似たタブとみなすキー（サイト = ホスト名）。ホスト名が無ければ、そのタブだけのキーにする */
export function similarTabKey(tab: SortableTab): string {
  const host = tabUrl(tab)?.host.replace(/^www\./, "");
  return host ? host : `tab:${tab.id ?? tab.index}`;
}

/** 塊の中で隣に寄せるキー（ホスト名＋パスの先頭1階層。例：github.com/purooji） */
function subKey(tab: SortableTab): string {
  const url = tabUrl(tab);
  return (url && toGroupKey(url.href)) ?? similarTabKey(tab);
}

/** キーごとにまとめる。まとまりは最初に出てきた順、まとまりの中は元の順 */
function groupBy<T>(items: readonly T[], key: (item: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const group = groups.get(k);
    if (group) {
      group.push(item);
    } else {
      groups.set(k, [item]);
    }
  }
  return [...groups.values()];
}

/**
 * 似たタブの塊に分け、タブの多い塊から並べる（同じ数なら元々左にあった塊が先）。
 * 塊の中は、パスの先頭1階層が同じタブ同士を隣に寄せる
 */
export function clusterSimilarTabs<T extends SortableTab>(tabs: readonly T[]): T[][] {
  return groupBy(tabs, similarTabKey)
    .map((cluster, order) => ({ cluster, order }))
    .sort((a, b) => b.cluster.length - a.cluster.length || a.order - b.order)
    .map(({ cluster }) => groupBy(cluster, subKey).flat());
}

export type SimilarTabMove = { tabId: number; index: number };

/**
 * 並べ替えの計画。tabs.move に渡す手順を順に並べたもの（index は移動後のウィンドウ内の位置）。
 * 左から順に最終位置を確定させていく。タブグループのタブを左へ引き寄せる代わりに、
 * 前にいるグループ外のタブを一旦右端へ動かすので、グループのタブは常に同じグループの
 * タブの隣に置かれ、所属が変わらない
 */
export type SimilarTabSortPlan = { moves: SimilarTabMove[] };

/** 並べ替え後のタブIDの並び（ピン留めを除く） */
function targetOrder(unpinned: readonly IdentifiedTab[]): number[] {
  const ungrouped = unpinned.filter((tab) => tab.groupId === TAB_GROUP_ID_NONE);
  const clusters = clusterSimilarTabs(ungrouped);

  // 塊の切れ目（グループ外のタブを何枚並べた位置か）
  const boundaries = [0];
  for (const cluster of clusters) {
    boundaries.push((boundaries.at(-1) ?? 0) + cluster.length);
  }

  // 各グループを、元々左にあったグループ外のタブの枚数以上で、一番近い切れ目に置く
  const groupsAt = new Map<number, IdentifiedTab[][]>();
  for (const block of groupBy(unpinned, (tab) => String(tab.groupId))) {
    if (block[0]?.groupId === TAB_GROUP_ID_NONE) continue;
    const firstIndex = unpinned.indexOf(block[0] as IdentifiedTab);
    const ungroupedBefore = unpinned
      .slice(0, firstIndex)
      .filter((tab) => tab.groupId === TAB_GROUP_ID_NONE).length;
    const at = boundaries.findIndex((boundary) => boundary >= ungroupedBefore);
    groupsAt.set(at, [...(groupsAt.get(at) ?? []), clusterSimilarTabs(block).flat()]);
  }

  const target: number[] = [];
  boundaries.forEach((_, at) => {
    for (const group of groupsAt.get(at) ?? []) {
      target.push(...group.map((tab) => tab.id));
    }
    for (const tab of clusters[at] ?? []) {
      target.push(tab.id);
    }
  });
  return target;
}

/** ウィンドウのタブから並べ替えの計画を立てる（ブラウザAPIは呼ばない） */
export function planSimilarTabSort(tabs: readonly SortableTab[]): SimilarTabSortPlan {
  const ordered = [...tabs].sort((a, b) => a.index - b.index);
  const unpinned = ordered.filter((tab) => !tab.pinned);
  // IDの無いタブがあると位置を計算できないので、何もしない
  if (!unpinned.every((tab): tab is IdentifiedTab => tab.id !== undefined)) {
    return { moves: [] };
  }
  const offset = ordered.length - unpinned.length;
  const last = ordered.length - 1;
  const grouped = new Set(
    unpinned.filter((tab) => tab.groupId !== TAB_GROUP_ID_NONE).map((tab) => tab.id),
  );

  const target = targetOrder(unpinned);
  // 今の並びを手元で動かしながら、左から順に最終位置を確定させる
  const current = unpinned.map((tab) => tab.id);
  const moves: SimilarTabMove[] = [];
  const move = (tabId: number, to: number) => {
    current.splice(current.indexOf(tabId), 1);
    current.splice(to, 0, tabId);
    moves.push({ tabId, index: offset + to });
  };

  for (let i = 0; i < target.length; ) {
    const want = target[i] as number;
    const here = current[i] as number;
    if (here === want) {
      i++;
    } else if (grouped.has(want) && !grouped.has(here)) {
      // グループのタブをグループの外へ引き寄せると所属が変わるので、
      // 前にいるグループ外のタブを右端へどける（あとで最終位置に戻す）
      move(here, last - offset);
    } else {
      // 置く先の右隣は、同じグループのタブか、グループ外のタブ。
      // 左隣は確定済みのタブなので、グループの所属は変わらない
      move(want, i);
      i++;
    }
  }
  return { moves };
}

/** 並べ替えが必要か（ポップアップの「整理する」を押せるかの判定に使う） */
export function needsSimilarTabSort(tabs: readonly SortableTab[]): boolean {
  return planSimilarTabSort(tabs).moves.length > 0;
}

// ---- 実行 ----

/** テストでモックできるよう、使うAPIだけを受け取る */
export type SimilarTabsApi = {
  tabs: Pick<typeof browser.tabs, "query" | "move">;
};

const RETRY_ATTEMPTS = 5;
const RETRY_DELAY_MS = 200;

/** ユーザーがタブをドラッグしている間は編集できないので、少し待って再試行する */
export async function retryWhileDragging<T>(
  action: () => Promise<T>,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await action();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (attempt >= RETRY_ATTEMPTS || !/cannot be edited right now/i.test(message)) {
        throw error;
      }
      await wait(RETRY_DELAY_MS * attempt);
    }
  }
}

/**
 * ウィンドウの似たタブを隣り合わせに並べ替える。
 * 各タブは左隣が同じ塊のタブになる位置へ動くので、タブグループの所属は変わらない
 * （Chromeは移動先の左右の隣のタブからグループを決め、片側が自分と同じなら所属を保つ）。
 */
export async function sortSimilarTabs(
  api: SimilarTabsApi,
  windowId: number,
  wait?: (ms: number) => Promise<void>,
): Promise<void> {
  const { moves } = planSimilarTabSort(await api.tabs.query({ windowId }));
  for (const { tabId, index } of moves) {
    await retryWhileDragging(() => api.tabs.move(tabId, { windowId, index }), wait);
  }
}
