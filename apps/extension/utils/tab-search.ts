// ポップアップのタブ検索（#8）。開いているタブを、タイトル・URL・サービス名・タブグループの名前で探す。
// 権限を増やさないよう、タブとタブグループの情報（tabs・tabGroups）だけを使い、ページの中身は見ない。

export type SearchableTab = {
  id?: number;
  windowId: number;
  title?: string;
  url?: string;
  pendingUrl?: string;
  favIconUrl?: string;
  groupId?: number;
  /** Chromeが記録する、最後にタブを表示した時刻（epoch ms） */
  lastAccessed?: number;
};

export type SearchableGroup = { id: number; title?: string };

export type TabSearchResult = {
  id: number;
  windowId: number;
  title: string;
  url: string;
  favIconUrl?: string;
  /** タブグループの名前（グループに入っていなければ無し） */
  groupTitle?: string;
};

/** 一度に出す結果の数 */
export const MAX_SEARCH_RESULTS = 50;

/** ひらがなをカタカナに直す（コードポイントの差） */
const HIRAGANA_TO_KATAKANA = 0x60;

/**
 * 比べるための形にそろえる。全角・半角（NFKC）、大文字・小文字、空白、ひらがな・カタカナの違いをなくす
 * （例：「Google スライド」「googleｽﾗｲﾄﾞ」「googleすらいど」→「googleスライド」）
 */
export function normalizeForSearch(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[ぁ-ゖ]/g, (char) => String.fromCharCode(char.charCodeAt(0) + HIRAGANA_TO_KATAKANA));
}

type Service = {
  /** 画面に出す名前（ダッシュボードの「よく開くサイト」で使う） */
  label: string;
  /** このサービスを指す言葉（normalizeForSearch で比べる） */
  names: string[];
  matches: (url: URL) => boolean;
  /** false なら Google のサービスではない（「google○○」の名前を足さない）。書かなければ Google のサービス */
  google?: false;
};

const onHost =
  (host: string, path = "") =>
  (url: URL) =>
    url.hostname.replace(/^www\./, "") === host && url.pathname.startsWith(path);

/** よく使うサービスの呼び名（タイトルに名前が無いタブも、サービス名で見つかるようにする） */
const SERVICES: Service[] = [
  {
    label: "Google スライド",
    names: ["スライド", "slides"],
    matches: onHost("docs.google.com", "/presentation"),
  },
  {
    label: "Google スプレッドシート",
    names: ["スプレッドシート", "スプシ", "sheets"],
    matches: onHost("docs.google.com", "/spreadsheets"),
  },
  {
    label: "Google ドキュメント",
    names: ["ドキュメント", "docs"],
    matches: onHost("docs.google.com", "/document"),
  },
  {
    label: "Google フォーム",
    names: ["フォーム", "forms"],
    matches: onHost("docs.google.com", "/forms"),
  },
  { label: "Google ドライブ", names: ["ドライブ", "drive"], matches: onHost("drive.google.com") },
  {
    label: "Google Classroom",
    names: ["クラスルーム", "classroom"],
    matches: onHost("classroom.google.com"),
  },
  {
    label: "Google カレンダー",
    names: ["カレンダー", "calendar"],
    matches: onHost("calendar.google.com"),
  },
  { label: "Gmail", names: ["メール", "gmail"], matches: onHost("mail.google.com") },
  {
    label: "YouTube",
    names: ["ユーチューブ", "youtube"],
    matches: onHost("youtube.com"),
    google: false,
  },
];

/** URLから、そのタブのサービスの呼び名を集める（Googleのサービスは「google○○」でも見つかるよう google を付けた名前も足す） */
function serviceNames(rawUrl: string): string[] {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return [];
  }
  return SERVICES.filter((service) => service.matches(url)).flatMap((service) =>
    service.google === false
      ? service.names
      : service.names.flatMap((name) => [name, `google${name}`]),
  );
}

/**
 * URLがよく使うサービスなら、その名前を返す（例：docs.google.com/presentation/… → Google スライド）。
 * 同じドメインの中でサービスを分けるため（docs.google.com にスライド・ドキュメントなどが入っている）
 */
export function serviceLabelOf(rawUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  return SERVICES.find((service) => service.matches(url))?.label ?? null;
}

/** 検索の言葉に分ける（半角・全角の空白で区切る）。空なら [] */
export function splitQuery(query: string): string[] {
  return query
    .split(/[\s　]+/)
    .map(normalizeForSearch)
    .filter((word) => word !== "");
}

/**
 * 開いているタブから、検索の言葉を全部含むタブを探す。
 * タイトル・URL・サービス名・タブグループの名前のどこかに含まれていればよい。最近見たタブから並べる
 */
export function searchTabs(
  tabs: readonly SearchableTab[],
  groups: readonly SearchableGroup[],
  query: string,
): TabSearchResult[] {
  const words = splitQuery(query);
  if (words.length === 0) return [];
  const groupTitles = new Map(groups.map((group) => [group.id, group.title]));

  return tabs
    .flatMap((tab) => {
      const url = tab.url || tab.pendingUrl;
      if (tab.id === undefined || !url) return [];
      const title = tab.title || url;
      const groupTitle = (tab.groupId !== undefined && groupTitles.get(tab.groupId)) || undefined;
      // 言葉が項目の境目をまたいで当たらないよう、項目は改行で区切る（normalizeForSearch は空白を消すため）
      const haystack = [title, url, groupTitle ?? "", ...serviceNames(url)]
        .map(normalizeForSearch)
        .join("\n");
      if (!words.every((word) => haystack.includes(word))) return [];
      return [
        {
          result: {
            id: tab.id,
            windowId: tab.windowId,
            title,
            url,
            favIconUrl: tab.favIconUrl,
            groupTitle,
          },
          lastAccessed: tab.lastAccessed ?? 0,
        },
      ];
    })
    .sort((a, b) => b.lastAccessed - a.lastAccessed)
    .slice(0, MAX_SEARCH_RESULTS)
    .map(({ result }) => result);
}
