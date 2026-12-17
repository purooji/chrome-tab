import { toGroupKey } from "@tab-tidy/shared";
import { describe, expect, it } from "vitest";
import { type SuggestionEvent, suggestPresets } from "../utils/preset-suggestions";

let clock = 0;

/** 1セッション分のイベントを作る（それぞれ新しいタブで開いたもの） */
function session(
  sessionId: string,
  urls: string[],
  source: SuggestionEvent["source"] = "opened",
  openedBy: SuggestionEvent["openedBy"] = "tab",
): SuggestionEvent[] {
  return urls.map((url) => {
    clock += 1000;
    return {
      url,
      domain: new URL(url).hostname,
      groupKey: toGroupKey(url) ?? url,
      sessionId,
      source,
      openedBy,
      openedAt: clock,
    };
  });
}

function repeat(times: number, prefix: string, urls: string[]): SuggestionEvent[] {
  return Array.from({ length: times }, (_, i) => session(`${prefix}-${i}`, urls)).flat();
}

const GITHUB = "https://github.com/purooji/chrome-tab";
const NOTION = "https://www.notion.so/team";
const SLACK = "https://app.slack.com/client";
const DOCS = "https://docs.google.com/document/d/abc";
const SEARCH = "https://www.google.com/search";
const SITE_Y = "https://y.example/";

describe("suggestPresets", () => {
  it("3回以上一緒に開いた組み合わせを候補にする", () => {
    const [suggestion, ...rest] = suggestPresets(repeat(3, "s", [GITHUB, NOTION]), []);

    expect(rest).toEqual([]);
    expect(suggestion).toMatchObject({
      name: "github.com + www.notion.so",
      groupKeys: ["github.com/purooji", "www.notion.so/team"],
      urls: [GITHUB, NOTION],
      support: 3,
    });
  });

  it("2回しか一緒に開いていなければ候補にしない（しきい値は変えられる）", () => {
    const events = repeat(2, "s", [GITHUB, NOTION]);
    expect(suggestPresets(events, [])).toEqual([]);
    expect(suggestPresets(events, [], { minSupport: 2 })).toHaveLength(1);
  });

  it("別々のセッションで開いただけのタブは組み合わせにしない", () => {
    const events = [...repeat(3, "a", [GITHUB, SLACK]), ...repeat(3, "b", [NOTION, DOCS])];
    // 回数が同じなら最近開いた組み合わせが先
    expect(suggestPresets(events, []).map((s) => s.groupKeys)).toEqual([
      ["docs.google.com/document", "www.notion.so/team"],
      ["app.slack.com/client", "github.com/purooji"],
    ]);
  });

  it("snapshot（起動時の取り込み・復元）は数えない", () => {
    const events = [
      ...Array.from({ length: 3 }, (_, i) =>
        session(`r-${i}`, [GITHUB, NOTION], "snapshot"),
      ).flat(),
    ];
    expect(suggestPresets(events, [])).toEqual([]);
  });

  it("同じタブでページを移っただけの組み合わせは数えない", () => {
    // 検索してから同じタブでGitHubに移る、を3回
    const events = Array.from({ length: 3 }, (_, i) => [
      ...session(`n-${i}`, [SEARCH]),
      ...session(`n-${i}`, [GITHUB], "opened", "navigation"),
    ]).flat();
    expect(suggestPresets(events, [])).toEqual([]);
  });

  describe("どこでも出てくるサイト", () => {
    // 検索は23回のセッションに出てくるが、サイトYと一緒なのは3回だけ
    const events = [
      ...Array.from({ length: 20 }, (_, i) =>
        session(`u-${i}`, [SEARCH, `https://once${i}.example/`]),
      ).flat(),
      ...repeat(3, "y", [SEARCH, SITE_Y]),
      ...repeat(3, "g", [GITHUB, NOTION]),
    ];

    it("一緒に開く割合が低ければ、回数が足りていても候補にしない", () => {
      expect(suggestPresets(events, []).map((s) => s.groupKeys)).toEqual([
        ["github.com/purooji", "www.notion.so/team"],
      ]);
    });

    it("しきい値（minAllConfidence）は変えられる", () => {
      expect(suggestPresets(events, [], { minAllConfidence: 0 })).toHaveLength(2);
    });
  });

  it("同じセッションで同じ groupKey を何度開いても1回と数える", () => {
    const events = [
      ...session("s-0", [GITHUB, `${GITHUB}/issues`, NOTION]),
      ...session("s-1", [GITHUB, NOTION]),
    ];
    expect(suggestPresets(events, [], { minSupport: 2 })[0]?.support).toBe(2);
  });

  describe("大きい組み合わせへのまとめ", () => {
    it("ほぼ同じ回数なら、小さい組み合わせは大きい組み合わせにまとめる", () => {
      const events = repeat(4, "s", [GITHUB, NOTION, SLACK]);
      expect(suggestPresets(events, []).map((s) => s.groupKeys.length)).toEqual([3]);
    });

    it("小さい組み合わせの方がずっと多く開かれていれば両方残す", () => {
      const events = [
        ...repeat(10, "pair", [GITHUB, NOTION]),
        ...repeat(3, "triple", [GITHUB, NOTION, SLACK]),
      ];
      expect(suggestPresets(events, []).map((s) => [s.groupKeys.length, s.support])).toEqual([
        [2, 13],
        [3, 3],
      ]);
    });
  });

  describe("既存のプリセットとの重複", () => {
    const events = repeat(3, "s", [GITHUB, NOTION]);

    it("既存のプリセットに含まれる組み合わせは除外する（URLが違っても groupKey で比べる）", () => {
      const presets = [
        {
          urls: ["https://github.com/purooji/other-repo", "https://www.notion.so/team/page", SLACK],
        },
      ];
      expect(suggestPresets(events, presets)).toEqual([]);
    });

    it("重なりが小さいプリセットがあっても候補にする", () => {
      const presets = [{ urls: [GITHUB, SLACK, DOCS] }];
      expect(suggestPresets(events, presets)).toHaveLength(1);
    });

    it("プリセットのURLが不正でも落ちない", () => {
      expect(suggestPresets(events, [{ urls: ["not a url"] }])).toHaveLength(1);
    });
  });

  it("代表URLは、その組み合わせのセッションで一番よく開かれたURL", () => {
    const issues = `${GITHUB}/issues`;
    const events = [
      ...session("s-0", [issues, NOTION]),
      ...session("s-1", [issues, NOTION]),
      ...session("s-2", [GITHUB, NOTION]),
      // 組み合わせと関係ないセッションで開いたURLは数えない
      ...repeat(5, "other", [GITHUB, DOCS]),
    ];
    const suggestion = suggestPresets(events, []).find((s) =>
      s.groupKeys.includes("www.notion.so/team"),
    );
    expect(suggestion?.urls).toEqual([issues, NOTION]);
  });

  it("回数の多い順、同じなら大きい組み合わせ、最近開いた順に並べ、上限で切る", () => {
    const events = [
      ...repeat(3, "old", [SLACK, DOCS]),
      ...repeat(5, "many", [GITHUB, NOTION]),
      ...repeat(3, "new", [GITHUB, DOCS]),
    ];
    const result = suggestPresets(events, []);
    expect(result.map((s) => s.support)).toEqual([5, 3, 3]);
    expect(result[1]?.groupKeys).toEqual(["docs.google.com/document", "github.com/purooji"]);
    expect(suggestPresets(events, [], { limit: 1 })).toHaveLength(1);
  });

  it("組み合わせのサイズは maxSize まで", () => {
    const six = [1, 2, 3, 4, 5, 6].map((n) => `https://site${n}.example`);
    const result = suggestPresets(repeat(3, "s", six), []);
    expect(Math.max(...result.map((s) => s.groupKeys.length))).toBe(5);
  });

  it("1セッションでタブを大量に開いても、全体でよく開かれる groupKey を優先して扱う", () => {
    const noise = Array.from({ length: 20 }, (_, n) => `https://noise${n}.example`);
    const events = [
      ...repeat(3, "busy", [...noise, GITHUB, NOTION]),
      ...repeat(5, "usual", [GITHUB, NOTION]),
    ];
    const result = suggestPresets(events, []);
    expect(result[0]?.groupKeys).toEqual(["github.com/purooji", "www.notion.so/team"]);
  });

  describe("計算時間", () => {
    let seed = 0;
    const random = () => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed / 2_147_483_648;
    };
    const pick = (sites: string[]) => sites[Math.floor(random() * sites.length)] as string;
    const sitesOf = (count: number) =>
      Array.from({ length: count }, (_, n) => `https://site${n}.example/path`);

    // CIは遅いマシンで他のテストファイルと同時に動くので、1回だけ測ると初回のJITや
    // 他の処理の割り込みまで数えてしまう（ローカル22msがCIで115msになった）。
    // 1回ならしてから3回測り、一番速い値で計算そのものの時間を見る
    function measure(events: SuggestionEvent[]) {
      const result = suggestPresets(events, []);
      let elapsed = Number.POSITIVE_INFINITY;
      for (let i = 0; i < 3; i++) {
        const started = performance.now();
        suggestPresets(events, []);
        elapsed = Math.min(elapsed, performance.now() - started);
      }
      return { result, elapsed };
    }

    it("90日分の現実的なログ（約4000件）なら100ms以内", () => {
      // groupKey 80種類、1セッション2〜6件、決まった作業パターン5種類を4割のセッションで開く
      seed = 7;
      const sites = sitesOf(80);
      const events = Array.from({ length: 1000 }, (_, i) => {
        const pattern =
          random() < 0.4
            ? sites.slice((i % 5) * 4, (i % 5) * 4 + 2 + Math.floor(random() * 3))
            : [];
        const extra = Array.from({ length: 1 + Math.floor(random() * 4) }, () => pick(sites));
        return session(`real-${i}`, [...pattern, ...extra]);
      }).flat();
      expect(events.length).toBeGreaterThan(3000);

      const { result, elapsed } = measure(events);
      expect(result.length).toBeGreaterThan(0);
      expect(elapsed).toBeLessThan(100);
    });

    it("ほぼ全部の組み合わせが頻出になる最悪のケースでも1秒以内", () => {
      // groupKey 40種類のセッションに毎回ランダムに最大10件混ぜる（ローカルで約130ms）
      seed = 42;
      const sites = sitesOf(40);
      const events = Array.from({ length: 600 }, (_, i) => {
        const pattern = sites.slice((i % 4) * 3, (i % 4) * 3 + 3);
        const extra = Array.from({ length: 1 + Math.floor(random() * 10) }, () => pick(sites));
        return session(`dense-${i}`, [...pattern, ...extra]);
      }).flat();

      expect(measure(events).elapsed).toBeLessThan(1000);
    });
  });
});
