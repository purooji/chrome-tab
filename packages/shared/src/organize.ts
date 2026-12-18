import { z } from "zod";

// タブの整理（#83）。Webの設定ページの「タブの整理」で、ブラウザで開いている本物のタブを見て整理する。
// タブはWebから直接さわれないので、おすすめプリセット・一般設定と同じ externally_connectable のメッセージで
// 拡張機能に頼む。対象は、設定ページを開いているウィンドウのタブ（設定ページ自身は除く）。

/** 拡張機能からWebに渡す、開いているタブ1つ分 */
export const browserTabSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  url: z.string(),
  /** Chromeが記録する、最後にタブを表示した時刻（epoch ms） */
  lastAccessed: z.number().optional(),
  pinned: z.boolean(),
  /** サイトのファビコン（#102）。拡張機能が使えるものだけを送る。古い拡張機能からは来ない */
  favIconUrl: z.string().optional(),
});

export type BrowserTab = z.infer<typeof browserTabSchema>;

/** 閉じたタブを「元に戻す」で開き直すための情報（閉じたときに拡張機能が返す） */
export const closedTabSchema = z.object({
  url: z.string(),
  windowId: z.number().int(),
  index: z.number().int().min(0),
  groupId: z.number().int(),
});

export type ClosedTab = z.infer<typeof closedTabSchema>;

/** 一度に扱うタブの上限（念のため） */
const MAX_TABS = 1000;

export const getOpenTabsRequestSchema = z.object({ type: z.literal("get-open-tabs") });

/**
 * 閉じるタブ。一覧で見たときのURLも送り、拡張機能はページが変わっていないタブだけを閉じる（#88）。
 * 一覧を読み込んでから「閉じる」を押すまでに、そのタブで別のページを開いていることがあるため
 */
export const closeTabsRequestSchema = z.object({
  type: z.literal("close-tabs"),
  tabs: z
    .array(z.object({ id: z.number().int(), url: z.string() }))
    .min(1)
    .max(MAX_TABS),
});

export const reopenTabsRequestSchema = z.object({
  type: z.literal("reopen-tabs"),
  tabs: z.array(closedTabSchema).min(1).max(MAX_TABS),
});

export const sortSimilarTabsRequestSchema = z.object({ type: z.literal("sort-similar-tabs") });

export const activateTabRequestSchema = z.object({
  type: z.literal("activate-tab"),
  tabId: z.number().int(),
});

export type GetOpenTabsRequest = z.infer<typeof getOpenTabsRequestSchema>;
export type CloseTabsRequest = z.infer<typeof closeTabsRequestSchema>;
export type ReopenTabsRequest = z.infer<typeof reopenTabsRequestSchema>;
export type SortSimilarTabsRequest = z.infer<typeof sortSimilarTabsRequestSchema>;
export type ActivateTabRequest = z.infer<typeof activateTabRequestSchema>;

const errorResponseSchema = z.object({ ok: z.literal(false), error: z.string() });

/** 開いているタブと、「見ていないタブ」とみなす日数・いつも守るサイト（一般設定） */
export const openTabsResponseSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    tabs: z.array(browserTabSchema),
    unusedTabDays: z.number().int().min(1),
    protectedSites: z.array(z.string()).default([]),
  }),
  errorResponseSchema,
]);

/** 閉じたタブ（開き直す用）と、ページが変わっていたので閉じなかったタブの数 */
export const closeTabsResponseSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    closed: z.array(closedTabSchema),
    skipped: z.number().int().min(0).default(0),
  }),
  errorResponseSchema,
]);

/** 開き直す・並べ替える・切り替える */
export const tabActionResponseSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true) }),
  errorResponseSchema,
]);

export type OpenTabsResponse = z.infer<typeof openTabsResponseSchema>;
export type CloseTabsResponse = z.infer<typeof closeTabsResponseSchema>;
export type TabActionResponse = z.infer<typeof tabActionResponseSchema>;
