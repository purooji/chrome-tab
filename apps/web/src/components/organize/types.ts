/** ブラウザで開いているタブ1つ分 */
export type OpenTab = {
  id: string;
  title: string;
  url: string;
  /** 最後にそのタブを見た時刻（ミリ秒） */
  lastViewedAt: number;
  /** ピン留めのタブ。整理しても閉じない */
  pinned?: boolean;
  /** サイトのファビコン（#102）。無いときは頭文字を出す */
  favIconUrl?: string;
};

/** 同じページが2つ以上開いているときの、そのページのまとまり */
export type DuplicateGroup = {
  key: string;
  title: string;
  /** 最近見た順。先頭は残す候補 */
  tabs: OpenTab[];
};

/** サイト（ドメイン）ごとのまとまり */
export type SiteGroup = {
  host: string;
  /** 最近見た順 */
  tabs: OpenTab[];
};

/** 一覧の行の状態。閉じる＝チェックあり、残す＝チェックなし、守る＝チェックできない */
export type RowStatus = "close" | "keep" | "protected";
