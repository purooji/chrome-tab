import { normalizeUrl, toGroupKey } from "@tab-tidy/shared";
import type { TabEvent } from "./usage-log/db";

// 利用ログから「よく一緒に開くタブの組み合わせ」を見つけて、プリセットの候補にする（#43）。
// Dexie・ブラウザAPIに依存しない純粋関数。呼び出し側でログを読み出して渡す。

export type SuggestionEvent = Pick<
  TabEvent,
  "url" | "domain" | "groupKey" | "sessionId" | "source" | "openedBy" | "openedAt"
>;

export type SuggestPresetsOptions = {
  /** 何回のセッションで一緒に開かれたら候補にするか */
  minSupport: number;
  /** 組み合わせに含める groupKey の数 */
  minSize: number;
  maxSize: number;
  /** 1セッションで扱う groupKey の上限。超えた分は全体でよく開かれるものを優先して残す */
  maxKeysPerSession: number;
  /**
   * all-confidence（組み合わせの回数 ÷ 含まれる groupKey のうち一番多い単独の回数）の下限。
   * 検索・メールのようにどのセッションにも出てくるサイトは回数だけ見ると何とでも組み合わさるため、
   * 「そのサイトを開いたときに、どれくらいの割合で一緒に開いているか」で絞る。
   * （例：検索100回・サイトY5回・一緒に3回 → 0.03 で除外。いつも一緒に開くなら 1.0）
   */
  minAllConfidence: number;
  /**
   * 小さい組み合わせを、それを含む大きい組み合わせにまとめて除外する基準。
   * 大きい方の回数が小さい方の回数のこの割合以上なら、小さい方を除外する。
   * （例：A+B が10回・A+B+C が3回なら A+B は残す。A+B が4回・A+B+C が4回なら A+B を除外）
   */
  absorbRatio: number;
  /** 既存のプリセットと groupKey の重なり（Jaccard係数）がこれ以上なら「ほぼ同じ」として除外する */
  existingSimilarity: number;
  /** 返す候補の最大数 */
  limit: number;
};

export const DEFAULT_SUGGEST_OPTIONS: SuggestPresetsOptions = {
  minSupport: 3,
  minSize: 2,
  maxSize: 5,
  maxKeysPerSession: 10,
  minAllConfidence: 0.2,
  absorbRatio: 0.8,
  existingSimilarity: 0.75,
  limit: 10,
};

export type PresetSuggestion = {
  /** groupKey を並べた安定したID（却下した候補の保存などに使う） */
  id: string;
  /** 初期の名前（ドメインを「 + 」でつなげたもの） */
  name: string;
  groupKeys: string[];
  /** 各 groupKey の代表URL（その組み合わせが開かれたセッションで一番よく開かれたURL） */
  urls: string[];
  /** 一緒に開かれたセッションの数 */
  support: number;
  /** 最後に一緒に開かれた時刻 */
  lastSeenAt: number;
};

type UrlStat = { count: number; lastOpenedAt: number };

type Session = {
  keys: string[];
  /** groupKey → URL → 開かれた回数 */
  urls: Map<string, Map<string, UrlStat>>;
  domains: Map<string, string>;
  lastOpenedAt: number;
};

// 正規化済みURLのホスト名・パスに生の空白は含まれないため、区切りに使える
const KEY_SEPARATOR = " ";

export function suggestPresets(
  events: readonly SuggestionEvent[],
  existingPresets: readonly { urls: readonly string[] }[],
  options: Partial<SuggestPresetsOptions> = {},
): PresetSuggestion[] {
  const opts = { ...DEFAULT_SUGGEST_OPTIONS, ...options };
  const sessions = buildSessions(events, opts.maxKeysPerSession);
  const { itemsets, singleSupport } = findFrequentItemsets(sessions, opts);
  const correlated = itemsets.filter(
    (itemset) => allConfidence(itemset, singleSupport) >= opts.minAllConfidence,
  );
  const candidates = removeAbsorbed(correlated, opts);
  const presetKeySets = existingPresets.map(toPresetKeySet);

  return (
    candidates
      .filter(
        ({ keys }) =>
          !presetKeySets.some((preset) => isNearlySame(keys, preset, opts.existingSimilarity)),
      )
      .map((itemset) => ({
        ...itemset,
        id: toId(itemset.keys),
        lastSeenAt: Math.max(...itemset.sessionIndexes.map((i) => sessions[i]?.lastOpenedAt ?? 0)),
      }))
      .sort(
        (a, b) =>
          b.sessionIndexes.length - a.sessionIndexes.length ||
          b.keys.length - a.keys.length ||
          b.lastSeenAt - a.lastSeenAt ||
          compare(a.id, b.id),
      )
      // 代表URLの集計は重いので、返す分だけ行う
      .slice(0, opts.limit)
      .map(({ keys, sessionIndexes }) => toSuggestion(keys, sessionIndexes, sessions))
  );
}

function buildSessions(events: readonly SuggestionEvent[], maxKeys: number): Session[] {
  const bySession = new Map<string, Session>();
  for (const event of events) {
    // snapshot（起動時の取り込み・復元）と、同じタブでのページ移動は「一緒に開いた」とは言えないので使わない
    if (event.source !== "opened" || event.openedBy !== "tab") {
      continue;
    }
    let session = bySession.get(event.sessionId);
    if (!session) {
      session = { keys: [], urls: new Map(), domains: new Map(), lastOpenedAt: 0 };
      bySession.set(event.sessionId, session);
    }
    let urls = session.urls.get(event.groupKey);
    if (!urls) {
      urls = new Map();
      session.urls.set(event.groupKey, urls);
      session.domains.set(event.groupKey, event.domain);
    }
    const stat = urls.get(event.url) ?? { count: 0, lastOpenedAt: 0 };
    urls.set(event.url, {
      count: stat.count + 1,
      lastOpenedAt: Math.max(stat.lastOpenedAt, event.openedAt),
    });
    session.lastOpenedAt = Math.max(session.lastOpenedAt, event.openedAt);
  }

  const result = [...bySession.values()].filter((session) => session.urls.size >= 2);

  // 全体で何回のセッションに出てきたか。タブを大量に開いたセッションで残す groupKey を決めるのに使う
  const keyFrequency = new Map<string, number>();
  for (const session of result) {
    for (const key of session.urls.keys()) {
      keyFrequency.set(key, (keyFrequency.get(key) ?? 0) + 1);
    }
  }
  for (const session of result) {
    session.keys = [...session.urls.keys()]
      .sort((a, b) => (keyFrequency.get(b) ?? 0) - (keyFrequency.get(a) ?? 0) || compare(a, b))
      .slice(0, maxKeys)
      .sort(compare);
  }
  return result;
}

type Itemset = { keys: string[]; sessionIndexes: number[] };

/**
 * Apriori法。サイズ k の頻出な組み合わせだけを元に k+1 の候補を作るので、
 * 1セッション10件でも全組み合わせ（最大600件超）を数えずに済む。
 */
function findFrequentItemsets(
  sessions: readonly Session[],
  opts: SuggestPresetsOptions,
): { itemsets: Itemset[]; singleSupport: Map<string, number> } {
  const result: Itemset[] = [];
  let previous = new Set<string>();
  // サイズ1：単独で minSupport 回以上出てくる groupKey
  const singles = countCombinations(sessions, 1, null, () => true);
  const singleSupport = new Map<string, number>();
  for (const [id, sessionIndexes] of singles) {
    singleSupport.set(id, sessionIndexes.length);
    if (sessionIndexes.length >= opts.minSupport) {
      previous.add(id);
    }
  }

  for (let size = 2; size <= opts.maxSize && previous.size > 0; size++) {
    const frequentPrevious = previous;
    // 頻出な (k-1) の組み合わせに一度も出てこない groupKey は、k の組み合わせにも入りえない
    const usableKeys = new Set([...previous].flatMap((id) => id.split(KEY_SEPARATOR)));
    const counts = countCombinations(sessions, size, usableKeys, (keys) =>
      // 部分集合がすべて頻出でなければ、この組み合わせも頻出になりえない
      keys.every((_, skip) => frequentPrevious.has(toId(keys.filter((__, i) => i !== skip)))),
    );
    previous = new Set();
    for (const [id, sessionIndexes] of counts) {
      if (sessionIndexes.length >= opts.minSupport) {
        previous.add(id);
        if (size >= opts.minSize) {
          result.push({ keys: id.split(KEY_SEPARATOR), sessionIndexes });
        }
      }
    }
  }
  return { itemsets: result, singleSupport };
}

/** 組み合わせの回数 ÷ 含まれる groupKey のうち一番多い単独の回数 */
function allConfidence(itemset: Itemset, singleSupport: ReadonlyMap<string, number>): number {
  const maxSingle = Math.max(...itemset.keys.map((key) => singleSupport.get(key) ?? 0));
  return maxSingle === 0 ? 0 : itemset.sessionIndexes.length / maxSingle;
}

function countCombinations(
  sessions: readonly Session[],
  size: number,
  usableKeys: ReadonlySet<string> | null,
  isCandidate: (keys: string[]) => boolean,
): Map<string, number[]> {
  const counts = new Map<string, number[]>();
  sessions.forEach((session, index) => {
    const keys = usableKeys ? session.keys.filter((key) => usableKeys.has(key)) : session.keys;
    for (const combination of combinations(keys, size)) {
      if (!isCandidate(combination)) {
        continue;
      }
      const id = toId(combination);
      const indexes = counts.get(id);
      if (indexes) {
        indexes.push(index);
      } else {
        counts.set(id, [index]);
      }
    }
  });
  return counts;
}

/** ソート済みの配列から、順序を保った size 個の組み合わせを列挙する */
function* combinations(items: readonly string[], size: number): Generator<string[]> {
  const indexes = Array.from({ length: size }, (_, i) => i);
  if (size > items.length) {
    return;
  }
  while (true) {
    yield indexes.map((i) => items[i] as string);
    let i = size - 1;
    while (i >= 0 && indexes[i] === items.length - size + i) {
      i--;
    }
    if (i < 0) {
      return;
    }
    indexes[i] = (indexes[i] ?? 0) + 1;
    for (let j = i + 1; j < size; j++) {
      indexes[j] = (indexes[j - 1] ?? 0) + 1;
    }
  }
}

/**
 * 1つ大きい組み合わせ（サイズ k+1）だけを調べれば十分。
 * k+2 以上の組み合わせの回数は、間にある k+1 の組み合わせの回数以下なので、
 * k+2 で吸収される組み合わせは k+1 でも必ず吸収される。
 */
function removeAbsorbed(itemsets: readonly Itemset[], opts: SuggestPresetsOptions): Itemset[] {
  const support = new Map(
    itemsets.map((itemset) => [toId(itemset.keys), itemset.sessionIndexes.length]),
  );
  const absorbed = new Set<string>();
  for (const superset of itemsets) {
    const supersetSupport = superset.sessionIndexes.length;
    for (let skip = 0; skip < superset.keys.length; skip++) {
      const subsetId = toId(superset.keys.filter((_, i) => i !== skip));
      const subsetSupport = support.get(subsetId);
      if (subsetSupport !== undefined && supersetSupport >= subsetSupport * opts.absorbRatio) {
        absorbed.add(subsetId);
      }
    }
  }
  return itemsets.filter((itemset) => !absorbed.has(toId(itemset.keys)));
}

function toPresetKeySet(preset: { urls: readonly string[] }): Set<string> {
  const keys = new Set<string>();
  for (const url of preset.urls) {
    const key = toGroupKey(normalizeUrl(url));
    if (key !== null) {
      keys.add(key);
    }
  }
  return keys;
}

/** 既存のプリセットにすべて含まれている、または重なりが大きければ「ほぼ同じ」 */
function isNearlySame(keys: readonly string[], preset: Set<string>, threshold: number): boolean {
  if (preset.size === 0) {
    return false;
  }
  const shared = keys.filter((key) => preset.has(key)).length;
  if (shared === keys.length) {
    return true;
  }
  const union = keys.length + preset.size - shared;
  return shared / union >= threshold;
}

function toSuggestion(
  keys: string[],
  sessionIndexes: readonly number[],
  sessions: readonly Session[],
): PresetSuggestion {
  const supporting = sessionIndexes.map((index) => sessions[index] as Session);

  const urls = keys.map((key) => {
    const totals = new Map<string, UrlStat>();
    for (const session of supporting) {
      for (const [url, stat] of session.urls.get(key) ?? []) {
        const total = totals.get(url) ?? { count: 0, lastOpenedAt: 0 };
        totals.set(url, {
          count: total.count + stat.count,
          lastOpenedAt: Math.max(total.lastOpenedAt, stat.lastOpenedAt),
        });
      }
    }
    // 回数が同じなら、最近開いた方を代表にする
    const [best] = [...totals].sort(
      ([urlA, a], [urlB, b]) =>
        b.count - a.count || b.lastOpenedAt - a.lastOpenedAt || compare(urlA, urlB),
    );
    return best?.[0] ?? key;
  });

  const domains = keys.map((key) => supporting[0]?.domains.get(key) ?? key);

  return {
    id: toId(keys),
    name: [...new Set(domains)].join(" + "),
    groupKeys: keys,
    urls,
    support: sessionIndexes.length,
    lastSeenAt: Math.max(...supporting.map((session) => session.lastOpenedAt)),
  };
}

function toId(keys: readonly string[]): string {
  return keys.join(KEY_SEPARATOR);
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
