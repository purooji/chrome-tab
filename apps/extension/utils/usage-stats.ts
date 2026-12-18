import { siteOf } from "@tab-tidy/shared";
import { serviceLabelOf } from "./tab-search";
import type { TabEvent } from "./usage-log/db";

// ダッシュボード（#9）の集計。利用ログ（端末内の IndexedDB）を読んだ結果を渡すと、画面に出す数を返す。
// Dexie・ブラウザAPIに依存しない純粋関数。記録はどこにも送らない。
// 時刻・曜日は、この関数を動かしているパソコンの時刻（日本時間）で数える。

export type StatsEvent = Pick<
  TabEvent,
  "tabId" | "url" | "openedAt" | "closedAt" | "lastActivatedAt" | "source" | "openedBy"
>;

export const PERIOD_DAYS = [7, 30, 90] as const;
export type PeriodDays = (typeof PERIOD_DAYS)[number];

/** 時間帯の区切り（3時間ずつ。9〜12時 のように授業のコマに近い） */
export const SLOT_HOURS = 3;
export const WEEKDAY_LABELS = ["月", "火", "水", "木", "金", "土", "日"] as const;

/** これより少ないと「今週のまとめ」を出さない（少ない記録から言い切らないため） */
export const MIN_TABS_FOR_INSIGHTS = 30;

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** ページ移動の記録が、前の記録を閉じた時刻とどれくらいずれていても同じタブの続きとみなすか */
const NAVIGATION_GAP_MS = 2000;

export const DURATION_BUCKETS = [
  { label: "1分未満", max: MINUTE },
  { label: "1〜10分", max: 10 * MINUTE },
  { label: "10分〜1時間", max: HOUR },
  { label: "1〜6時間", max: 6 * HOUR },
  { label: "6時間〜1日", max: DAY },
  { label: "1日以上", max: Number.POSITIVE_INFINITY },
] as const;

/** 曜日（月=0 … 日=6） */
export function weekdayOf(time: number): number {
  return (new Date(time).getDay() + 6) % 7;
}

export function startOfDay(time: number): number {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/** 日をまたいで進める（夏時間が無くても、日付で数えるため Date で足す） */
function addDays(dayStart: number, days: number): number {
  const date = new Date(dayStart);
  date.setDate(date.getDate() + days);
  return date.getTime();
}

/** 「よく開くサイト」のまとめ方。Google のサービスは名前で分け、ほかはドメインでまとめる */
export function siteKeyOf(url: string): { key: string; label: string; domain: string } | null {
  // 新しいタブ・設定画面など、Webページでないものは数えない
  if (!/^https?:\/\//.test(url)) return null;
  const domain = siteOf(url);
  if (!domain) return null;
  const service = serviceLabelOf(url);
  return service
    ? { key: service, label: service, domain }
    : { key: domain, label: domain, domain };
}

export type Period = { start: number; end: number; days: number };

/** 今日を含む直近 days 日。前の期間は、その直前の同じ日数 */
export function periodOf(now: number, days: number): { current: Period; previous: Period } {
  const today = startOfDay(now);
  const start = addDays(today, -(days - 1));
  const previousStart = addDays(start, -days);
  return {
    current: { start, end: now, days },
    previous: { start: previousStart, end: start, days },
  };
}

/** 同じタブで続いた記録（ページ移動）を1つにまとめたもの */
export type TabChain = {
  start: number;
  /** まだ開いていれば null */
  end: number | null;
  /** 一度でも表示されたか */
  viewed: boolean;
  /** 起動時に取り込んだ記録から始まった（本当に開いた時刻は分からない） */
  fromSnapshot: boolean;
  /** 新しいタブで開いたものか */
  openedAsTab: boolean;
};

/** 記録を、同じタブで続いたものごとにまとめる */
export function buildChains(events: readonly StatsEvent[]): TabChain[] {
  const sorted = [...events].sort((a, b) => a.tabId - b.tabId || a.openedAt - b.openedAt);
  const chains: TabChain[] = [];
  let previous: StatsEvent | null = null;
  let chain: TabChain | null = null;
  for (const event of sorted) {
    const continues =
      chain !== null &&
      previous !== null &&
      event.openedBy === "navigation" &&
      previous.tabId === event.tabId &&
      previous.closedAt !== null &&
      Math.abs(event.openedAt - previous.closedAt) <= NAVIGATION_GAP_MS;
    if (continues && chain) {
      chain.end = event.closedAt;
      chain.viewed ||= event.lastActivatedAt !== null;
    } else {
      chain = {
        start: event.openedAt,
        end: event.closedAt,
        viewed: event.lastActivatedAt !== null,
        fromSnapshot: event.source === "snapshot",
        openedAsTab: event.openedBy === "tab",
      };
      chains.push(chain);
    }
    previous = event;
  }
  return chains;
}

const inPeriod = (time: number, period: Period) => time >= period.start && time < period.end;

/** 開いていた期間の重なりから、同時に開いていたタブの数のいちばん多いときを求める */
export function peakConcurrency(
  chains: readonly TabChain[],
  period: Period,
  now: number,
): { peak: number; at: number | null; daily: number[] } {
  const points: { time: number; delta: number }[] = [];
  for (const chain of chains) {
    const end = chain.end ?? now;
    if (end <= period.start || chain.start >= period.end) continue;
    points.push({ time: Math.max(chain.start, period.start), delta: 1 });
    points.push({ time: Math.min(end, period.end), delta: -1 });
  }
  // 同じ時刻なら閉じる方を先に数える（入れ替わりで1つ多く数えないため）
  points.sort((a, b) => a.time - b.time || a.delta - b.delta);
  const daily = new Array<number>(period.days).fill(0);
  let open = 0;
  let peak = 0;
  let at: number | null = null;
  const dayIndex = (time: number) =>
    Math.min(period.days - 1, Math.max(0, Math.round((startOfDay(time) - period.start) / DAY)));
  for (const point of points) {
    open += point.delta;
    if (point.delta > 0) {
      const index = dayIndex(point.time);
      daily[index] = Math.max(daily[index] ?? 0, open);
      if (open > peak) {
        peak = open;
        at = point.time;
      }
    }
  }
  // 日をまたいで開いたままのタブも、その日の数に入れる
  for (let index = 0; index < period.days; index += 1) {
    const dayStart = addDays(period.start, index);
    if (dayStart >= period.end) break;
    const openAtStart = chains.filter(
      (chain) => chain.start <= dayStart && (chain.end ?? now) > dayStart,
    ).length;
    daily[index] = Math.max(daily[index] ?? 0, openAtStart);
  }
  return { peak, at, daily };
}

export type SiteCount = { key: string; label: string; domain: string; count: number };

export type SiteFilter = { weekday?: number; slot?: number };

/** ページを開いた記録（同じタブでの移動も含む。起動時の取り込みは除く） */
export function pageVisits(events: readonly StatsEvent[], period: Period): StatsEvent[] {
  return events.filter((event) => event.source === "opened" && inPeriod(event.openedAt, period));
}

/** よく開くサイト。曜日・時間帯で絞り込める */
export function topSites(
  visits: readonly StatsEvent[],
  filter: SiteFilter = {},
  limit = 10,
): SiteCount[] {
  const counts = new Map<string, SiteCount>();
  for (const visit of visits) {
    if (filter.weekday !== undefined && weekdayOf(visit.openedAt) !== filter.weekday) continue;
    if (
      filter.slot !== undefined &&
      Math.floor(new Date(visit.openedAt).getHours() / SLOT_HOURS) !== filter.slot
    )
      continue;
    const site = siteKeyOf(visit.url);
    if (!site) continue;
    const current = counts.get(site.key) ?? { ...site, count: 0 };
    current.count += 1;
    counts.set(site.key, current);
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit);
}

/** その期間に、各曜日が何回あるか（記録を始める前の日は数えない） */
export function weekdayOccurrences(period: Period, recordingStart: number): number[] {
  const counts = new Array<number>(7).fill(0);
  const first = Math.max(period.start, startOfDay(recordingStart));
  for (let day = first; day < period.end; day = addDays(day, 1)) {
    counts[weekdayOf(day)] = (counts[weekdayOf(day)] ?? 0) + 1;
  }
  return counts;
}

/** 曜日×時間（7×24）。30日・90日でも比べられるよう、1週あたりの平均にする */
export function heatmap(visits: readonly StatsEvent[], occurrences: readonly number[]): number[][] {
  const grid = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));
  for (const visit of visits) {
    const row = grid[weekdayOf(visit.openedAt)];
    const hour = new Date(visit.openedAt).getHours();
    if (row) row[hour] = (row[hour] ?? 0) + 1;
  }
  return grid.map((row, weekday) => {
    const times = occurrences[weekday] ?? 0;
    return row.map((count) => (times > 0 ? count / times : 0));
  });
}

export type Delta = { previous: number } | null;

export type DashboardStats = {
  period: Period;
  /** 記録がある日数（入れたばかりなら期間より短い） */
  recordedDays: number;
  /** 前の期間の記録がそろっているか（差を出してよいか） */
  hasPrevious: boolean;
  openedTabs: { value: number; previous: number | null; daily: number[] };
  dailyAverage: { value: number; previous: number | null };
  concurrency: { peak: number; at: number | null; previous: number | null; daily: number[] };
  unviewed: {
    closed: number;
    unviewed: number;
    rate: number | null;
    previousRate: number | null;
    daily: (number | null)[];
  };
  durations: { label: string; count: number }[];
  stillOpen: number;
  heatmap: number[][];
  visits: StatsEvent[];
  insights: Insight[];
  /** 記録が少なく、まとめを出さない */
  tooFewForInsights: boolean;
};

/** 文の一部。strong は太字で出す */
export type InsightPart = { text: string; strong?: boolean };
export type Insight = { id: string; icon: InsightIcon; parts: InsightPart[] };
export type InsightIcon =
  "calendar" | "trend" | "hourglass" | "copy" | "layers" | "eye" | "zap" | "sun";

function dailyCounts(times: readonly number[], period: Period): number[] {
  const daily = new Array<number>(period.days).fill(0);
  for (const time of times) {
    const index = Math.round((startOfDay(time) - period.start) / DAY);
    if (index >= 0 && index < period.days) daily[index] = (daily[index] ?? 0) + 1;
  }
  return daily;
}

function unviewedOf(chains: readonly TabChain[], period: Period) {
  const closed = chains.filter(
    (chain) =>
      !chain.fromSnapshot &&
      chain.openedAsTab &&
      chain.end !== null &&
      inPeriod(chain.start, period),
  );
  const unviewed = closed.filter((chain) => !chain.viewed);
  return { closed, unviewed, rate: closed.length > 0 ? unviewed.length / closed.length : null };
}

export function computeDashboard(
  events: readonly StatsEvent[],
  now: number,
  days: number,
): DashboardStats {
  const { current, previous } = periodOf(now, days);
  const recordingStart = events.reduce((min, event) => Math.min(min, event.openedAt), now);
  const recordedDays = Math.max(
    1,
    Math.round((startOfDay(now) - Math.max(current.start, startOfDay(recordingStart))) / DAY) + 1,
  );
  const hasPrevious = events.length > 0 && recordingStart <= previous.start;

  const chains = buildChains(events);
  const visits = pageVisits(events, current);
  const previousVisits = pageVisits(events, previous);
  const tabOpens = visits.filter((event) => event.openedBy === "tab");
  const previousTabOpens = previousVisits.filter((event) => event.openedBy === "tab");

  const concurrency = peakConcurrency(chains, current, now);
  const previousConcurrency = hasPrevious ? peakConcurrency(chains, previous, now).peak : null;

  const unviewed = unviewedOf(chains, current);
  const previousUnviewed = hasPrevious ? unviewedOf(chains, previous).rate : null;
  const unviewedDaily = Array.from({ length: current.days }, (_, index) => {
    const dayStart = addDays(current.start, index);
    return unviewedOf(chains, { start: dayStart, end: addDays(dayStart, 1), days: 1 }).rate;
  });

  const durations = DURATION_BUCKETS.map((bucket) => ({ label: bucket.label, count: 0 }));
  for (const chain of chains) {
    if (chain.fromSnapshot || chain.end === null || !inPeriod(chain.start, current)) continue;
    const length = chain.end - chain.start;
    const index = DURATION_BUCKETS.findIndex((bucket) => length < bucket.max);
    const bucket = durations[index];
    if (bucket) bucket.count += 1;
  }
  const stillOpen = chains.filter((chain) => chain.end === null).length;

  const occurrences = weekdayOccurrences(current, recordingStart);

  const stats: DashboardStats = {
    period: current,
    recordedDays,
    hasPrevious,
    openedTabs: {
      value: tabOpens.length,
      previous: hasPrevious ? previousTabOpens.length : null,
      daily: dailyCounts(
        tabOpens.map((event) => event.openedAt),
        current,
      ),
    },
    dailyAverage: {
      value: tabOpens.length / recordedDays,
      previous: hasPrevious ? previousTabOpens.length / days : null,
    },
    concurrency: { ...concurrency, previous: previousConcurrency },
    unviewed: {
      closed: unviewed.closed.length,
      unviewed: unviewed.unviewed.length,
      rate: unviewed.rate,
      previousRate: previousUnviewed,
      daily: unviewedDaily,
    },
    durations,
    stillOpen,
    heatmap: heatmap(visits, occurrences),
    visits,
    insights: [],
    tooFewForInsights: tabOpens.length < MIN_TABS_FOR_INSIGHTS,
  };
  stats.insights = stats.tooFewForInsights
    ? []
    : buildInsights({ events, chains, stats, previousVisits, now, occurrences });
  return stats;
}

// ---- 今週のまとめ ----

type InsightInput = {
  events: readonly StatsEvent[];
  chains: readonly TabChain[];
  stats: DashboardStats;
  previousVisits: readonly StatsEvent[];
  now: number;
  occurrences: readonly number[];
};

const strong = (text: string): InsightPart => ({ text, strong: true });
const plain = (text: string): InsightPart => ({ text });

export function slotLabel(slot: number): string {
  return `${slot * SLOT_HOURS}〜${(slot + 1) * SLOT_HOURS}時`;
}

function formatDateTime(time: number): string {
  const date = new Date(time);
  return `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}時ごろ`;
}

function formatHours(ms: number): string {
  const hours = ms / HOUR;
  return hours >= 10 ? `${Math.round(hours)}時間` : `${Math.round(hours * 10) / 10}時間`;
}

/** 1. いちばんよく開く曜日・時間帯と、そのときのサイト */
function busiestSlot({ stats }: InsightInput): Insight | null {
  const totals = new Map<string, { weekday: number; slot: number; count: number }>();
  for (const visit of stats.visits) {
    const weekday = weekdayOf(visit.openedAt);
    const slot = Math.floor(new Date(visit.openedAt).getHours() / SLOT_HOURS);
    const key = `${weekday}-${slot}`;
    const current = totals.get(key) ?? { weekday, slot, count: 0 };
    current.count += 1;
    totals.set(key, current);
  }
  const best = [...totals.values()].sort((a, b) => b.count - a.count)[0];
  if (!best) return null;
  const [site] = topSites(stats.visits, { weekday: best.weekday, slot: best.slot }, 1);
  if (!site || site.count < 3) return null;
  return {
    id: "busiest-slot",
    icon: "calendar",
    parts: [
      strong(`${WEEKDAY_LABELS[best.weekday]}曜 ${slotLabel(best.slot)}`),
      plain("に、"),
      strong(site.label),
      plain(" をいちばんよく開いています"),
    ],
  };
}

/** 2. 毎週同じ曜日に開くサイト（30日・90日だけ） */
function weeklyHabit({ stats, occurrences }: InsightInput): Insight | null {
  if (stats.period.days < 30) return null;
  // 曜日・サイトごとに、開いた日を数える
  const dates = new Map<string, { weekday: number; label: string; days: Set<number> }>();
  for (const visit of stats.visits) {
    const site = siteKeyOf(visit.url);
    if (!site) continue;
    const weekday = weekdayOf(visit.openedAt);
    const key = `${weekday}|${site.key}`;
    const current = dates.get(key) ?? { weekday, label: site.label, days: new Set<number>() };
    current.days.add(startOfDay(visit.openedAt));
    dates.set(key, current);
  }
  const best = [...dates.values()]
    .filter(({ weekday, days }) => {
      const weeks = occurrences[weekday] ?? 0;
      // 3週以上、かつその曜日の4分の3以上で開いている
      return days.size >= 3 && days.size >= weeks * 0.75;
    })
    .sort((a, b) => b.days.size - a.days.size)[0];
  if (!best) return null;
  return {
    id: "weekly-habit",
    icon: "calendar",
    parts: [
      plain("毎週"),
      strong(`${WEEKDAY_LABELS[best.weekday]}曜`),
      plain("に "),
      strong(best.label),
      plain(" を開いています"),
    ],
  };
}

/** 3. 開いたタブの数の変化 */
function tabTrend({ stats }: InsightInput): Insight | null {
  const { value, previous } = stats.openedTabs;
  if (previous === null || previous === 0) return null;
  const change = (value - previous) / previous;
  if (Math.abs(change) < 0.1) return null;
  return {
    id: "tab-trend",
    icon: "trend",
    parts: [
      plain("タブを開く数が前の期間より "),
      strong(`${Math.round(Math.abs(change) * 100)}%`),
      plain(change > 0 ? " 増えました" : " 減りました"),
    ],
  };
}

/** 4. 前の期間より多く開くようになったサイト */
function risingSite({ stats, previousVisits }: InsightInput): Insight | null {
  if (!stats.hasPrevious) return null;
  const before = new Map(
    topSites(previousVisits, {}, Number.POSITIVE_INFINITY).map((site) => [site.key, site.count]),
  );
  const best = topSites(stats.visits, {}, Number.POSITIVE_INFINITY)
    .filter((site) => site.count >= 5 && site.count >= 2 * (before.get(site.key) ?? 0))
    .sort(
      (a, b) =>
        b.count / Math.max(1, before.get(b.key) ?? 0) -
        a.count / Math.max(1, before.get(a.key) ?? 0),
    )[0];
  if (!best) return null;
  return {
    id: "rising-site",
    icon: "trend",
    parts: [strong(best.label), plain(" を前の期間より多く開くようになりました")],
  };
}

/** 5. 1日以上開きっぱなしのタブ */
function longOpen({ chains, stats, now }: InsightInput): Insight | null {
  const count = chains.filter(
    (chain) => (chain.end ?? now) - chain.start >= DAY && (chain.end ?? now) > stats.period.start,
  ).length;
  if (count < 1) return null;
  return {
    id: "long-open",
    icon: "hourglass",
    parts: [
      strong("1日以上"),
      plain("開きっぱなしのタブが "),
      strong(`${count}件`),
      plain(" あります"),
    ],
  };
}

/** 6. 同じページを同時に2つ以上開いていた回数 */
function duplicates({ events, stats, now }: InsightInput): Insight | null {
  const byUrl = new Map<string, StatsEvent[]>();
  for (const event of events) {
    const list = byUrl.get(event.url) ?? [];
    list.push(event);
    byUrl.set(event.url, list);
  }
  let count = 0;
  for (const visit of stats.visits) {
    const others = byUrl.get(visit.url) ?? [];
    if (
      others.some(
        (other) =>
          other !== visit &&
          other.tabId !== visit.tabId &&
          other.openedAt <= visit.openedAt &&
          (other.closedAt ?? now) > visit.openedAt,
      )
    )
      count += 1;
  }
  if (count < 3) return null;
  return {
    id: "duplicates",
    icon: "copy",
    parts: [
      plain("同じページを同時に2つ以上開いていたことが "),
      strong(`${count}回`),
      plain(" あります"),
    ],
  };
}

/** 7. 同時に開いていたタブのいちばん多いとき */
function peak({ stats }: InsightInput): Insight | null {
  const { peak, at } = stats.concurrency;
  if (peak < 20 || at === null) return null;
  return {
    id: "peak",
    icon: "layers",
    parts: [
      plain("同時に開いていたタブは最大 "),
      strong(`${peak}個`),
      plain(`（${formatDateTime(at)}）`),
    ],
  };
}

/** 8. 見ずに閉じたタブの割合 */
function unviewed({ stats }: InsightInput): Insight | null {
  const { rate, closed } = stats.unviewed;
  if (rate === null || rate < 0.1 || closed < 10) return null;
  return {
    id: "unviewed",
    icon: "eye",
    parts: [plain("見ずに閉じたタブが "), strong(`${Math.round(rate * 100)}%`), plain(" あります")],
  };
}

/** ページを開いていた時間（記録ごと）をサイトでまとめる */
function pageDurations(stats: DashboardStats) {
  const bySite = new Map<string, { label: string; lengths: number[] }>();
  for (const visit of stats.visits) {
    if (visit.closedAt === null) continue;
    const site = siteKeyOf(visit.url);
    if (!site) continue;
    const current = bySite.get(site.key) ?? { label: site.label, lengths: [] };
    current.lengths.push(visit.closedAt - visit.openedAt);
    bySite.set(site.key, current);
  }
  return [...bySite.values()];
}

/** 9. 開いてもすぐ離れることが多いサイト */
function quickLeave({ stats }: InsightInput): Insight | null {
  const best = pageDurations(stats)
    .map(({ label, lengths }) => ({
      label,
      count: lengths.length,
      quick: lengths.filter((length) => length < MINUTE).length,
    }))
    .filter((site) => site.count >= 5 && site.quick >= site.count / 2)
    .sort((a, b) => b.quick - a.quick)[0];
  if (!best) return null;
  return {
    id: "quick-leave",
    icon: "zap",
    parts: [
      strong(best.label),
      plain(" は、開いて"),
      strong("1分以内"),
      plain("に閉じることが多いです"),
    ],
  };
}

/** 10. 長く開きっぱなしにしているサイト */
function longSite({ stats }: InsightInput): Insight | null {
  const best = pageDurations(stats)
    .filter(({ lengths }) => lengths.length >= 3)
    .map(({ label, lengths }) => ({
      label,
      average: lengths.reduce((sum, length) => sum + length, 0) / lengths.length,
    }))
    .filter((site) => site.average >= 3 * HOUR)
    .sort((a, b) => b.average - a.average)[0];
  if (!best) return null;
  return {
    id: "long-site",
    icon: "hourglass",
    parts: [
      strong(best.label),
      plain(" は、平均 "),
      strong(formatHours(best.average)),
      plain(" 開きっぱなしです"),
    ],
  };
}

/** 11. 平日と週末の違い */
function weekendDiff({ stats, occurrences }: InsightInput): Insight | null {
  const weekdayDays = occurrences.slice(0, 5).reduce((sum, n) => sum + n, 0);
  const weekendDays = (occurrences[5] ?? 0) + (occurrences[6] ?? 0);
  if (weekdayDays === 0 || weekendDays === 0) return null;
  const opens = stats.visits.filter((visit) => visit.openedBy === "tab");
  const weekend = opens.filter((visit) => weekdayOf(visit.openedAt) >= 5).length;
  const weekdayAverage = (opens.length - weekend) / weekdayDays;
  const weekendAverage = weekend / weekendDays;
  if (weekdayAverage === 0) return null;
  const ratio = weekendAverage / weekdayAverage;
  if (ratio <= 0.67) {
    return {
      id: "weekend",
      icon: "sun",
      parts: [
        plain("週末は、平日の"),
        strong(`${Math.round(ratio * 10) / 10}倍`),
        plain("しかタブを開いていません"),
      ],
    };
  }
  if (ratio >= 1.5) {
    return {
      id: "weekend",
      icon: "sun",
      parts: [
        plain("週末は、平日の"),
        strong(`${Math.round(ratio * 10) / 10}倍`),
        plain("タブを開いています"),
      ],
    };
  }
  return null;
}

/** 優先の高い順 */
const INSIGHT_RULES = [
  busiestSlot,
  weeklyHabit,
  tabTrend,
  risingSite,
  longOpen,
  duplicates,
  peak,
  unviewed,
  quickLeave,
  longSite,
  weekendDiff,
];

export const MAX_INSIGHTS = 3;

function buildInsights(input: InsightInput): Insight[] {
  const insights: Insight[] = [];
  for (const rule of INSIGHT_RULES) {
    if (insights.length >= MAX_INSIGHTS) break;
    const insight = rule(input);
    if (insight) insights.push(insight);
  }
  return insights;
}
