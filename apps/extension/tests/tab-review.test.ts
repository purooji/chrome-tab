import { describe, expect, it, vi } from "vitest";
import {
  closeReviewedTabs,
  findReviewCandidates,
  type TabReview,
  type TabReviewApi,
} from "../utils/tab-review";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 18);

type FakeTab = {
  id: number;
  url: string;
  title?: string;
  index: number;
  active: boolean;
  pinned: boolean;
  lastAccessed?: number;
  favIconUrl?: string;
};

/** 今のウィンドウのタブを持ち、query と remove だけを真似る */
function fakeApi(initial: Omit<FakeTab, "index" | "active" | "pinned">[]) {
  let tabs: FakeTab[] = initial.map((tab, index) => ({
    index,
    active: false,
    pinned: false,
    ...tab,
  }));
  const remove = vi.fn(async (ids: number | number[]) => {
    const removed = new Set([ids].flat());
    tabs = tabs.filter((tab) => !removed.has(tab.id));
  });
  const api = {
    tabs: { query: vi.fn(async () => tabs), remove },
  } as unknown as TabReviewApi;
  return {
    api,
    remove,
    ids: () => tabs.map((tab) => tab.id),
    update: (id: number, patch: Partial<FakeTab>) => {
      tabs = tabs.map((tab) => (tab.id === id ? { ...tab, ...patch } : tab));
    },
  };
}

const old = NOW - 10 * DAY;
const recent = NOW - DAY;
const A = "https://example.com/a";
const B = "https://example.com/b";

const allIds = (review: TabReview) => new Set(review.candidates.map(({ id }) => id));

describe("findReviewCandidates", () => {
  it("重複：残すタブ以外の重複を候補にする", async () => {
    const fake = fakeApi([
      { id: 1, url: A },
      { id: 2, url: B },
      { id: 3, url: A },
    ]);
    expect(await findReviewCandidates(fake.api, "duplicates", NOW)).toEqual([
      { id: 3, url: A, title: A },
    ]);
  });

  it("未使用：最後に表示してから7日以上たったタブを候補にする", async () => {
    const fake = fakeApi([
      { id: 1, url: A, title: "A", lastAccessed: recent },
      { id: 2, url: B, title: "B", lastAccessed: old },
    ]);
    // 確認ダイアログで「〇日前に表示」と出すため、最後に表示した時刻も持たせる
    expect(await findReviewCandidates(fake.api, "unused", NOW)).toEqual([
      { id: 2, url: B, title: "B", lastAccessed: old },
    ]);
  });

  it("未使用：一般設定の日数で数える", async () => {
    const fiveDaysAgo = NOW - 5 * DAY;
    const fake = fakeApi([{ id: 1, url: A, title: "A", lastAccessed: fiveDaysAgo }]);
    expect(await findReviewCandidates(fake.api, "unused", NOW)).toEqual([]);
    expect(await findReviewCandidates(fake.api, "unused", NOW, 3)).toEqual([
      { id: 1, url: A, title: "A", lastAccessed: fiveDaysAgo },
    ]);
  });

  it("いつも守るサイトのタブは、重複でも未使用でも候補にしない", async () => {
    const MAIL = "https://mail.google.com/mail/u/0";
    const fake = fakeApi([
      { id: 1, url: MAIL, lastAccessed: old },
      { id: 2, url: MAIL, lastAccessed: old },
      { id: 3, url: A, lastAccessed: old },
      { id: 4, url: A, lastAccessed: old },
    ]);
    const sites = ["mail.google.com"];
    expect(
      (await findReviewCandidates(fake.api, "duplicates", NOW, 7, sites)).map(({ id }) => id),
    ).toEqual([4]);
    expect(
      (await findReviewCandidates(fake.api, "unused", NOW, 7, sites)).map(({ id }) => id),
    ).toEqual([3, 4]);
  });

  it("今のウィンドウのタブだけを見る", async () => {
    const fake = fakeApi([]);
    await findReviewCandidates(fake.api, "unused", NOW);
    expect(fake.api.tabs.query).toHaveBeenCalledWith({ currentWindow: true });
  });
});

describe("findReviewCandidates のファビコン", () => {
  it("使えるファビコンだけを候補に付ける（#102）", async () => {
    const { api } = fakeApi([
      { id: 1, url: "https://a.example/", favIconUrl: "https://a.example/favicon.ico" },
      { id: 2, url: "https://a.example/", favIconUrl: "https://a.example/favicon.ico" },
      { id: 3, url: "https://b.example/", favIconUrl: "chrome://favicon/x" },
      { id: 4, url: "https://b.example/", favIconUrl: "chrome://favicon/x" },
    ]);
    const candidates = await findReviewCandidates(api, "duplicates", NOW);
    expect(candidates.map(({ id, favIconUrl }) => ({ id, favIconUrl }))).toEqual([
      { id: 2, favIconUrl: "https://a.example/favicon.ico" },
      { id: 4, favIconUrl: undefined },
    ]);
  });
});

describe("closeReviewedTabs", () => {
  it("閉じる直前の確認も、候補を集めたときと同じ日数で行う", async () => {
    const fiveDaysAgo = NOW - 5 * DAY;
    const fake = fakeApi([{ id: 1, url: A, lastAccessed: fiveDaysAgo }]);
    const review: TabReview = {
      kind: "unused",
      candidates: [{ id: 1, url: A, title: A, lastAccessed: fiveDaysAgo }],
      unusedDays: 3,
    };
    expect(await closeReviewedTabs(fake.api, review, new Set([1]), NOW)).toEqual({
      status: "closed",
      count: 1,
    });
    expect(fake.ids()).toEqual([]);
  });

  it("選んだ候補だけを閉じる", async () => {
    const fake = fakeApi([
      { id: 1, url: B, lastAccessed: old },
      { id: 2, url: `${B}/2`, lastAccessed: old },
      { id: 3, url: A, lastAccessed: recent },
    ]);
    const review: TabReview = {
      kind: "unused",
      candidates: await findReviewCandidates(fake.api, "unused", NOW),
    };

    const result = await closeReviewedTabs(fake.api, review, new Set([1]), NOW);

    expect(result).toEqual({ status: "closed", count: 1 });
    expect(fake.remove).toHaveBeenCalledWith([1]);
    expect(fake.ids()).toEqual([2, 3]);
  });

  it("重複も同じ流れで閉じる", async () => {
    const fake = fakeApi([
      { id: 1, url: A },
      { id: 2, url: A },
      { id: 3, url: A },
    ]);
    const review: TabReview = {
      kind: "duplicates",
      candidates: await findReviewCandidates(fake.api, "duplicates", NOW),
    };

    const result = await closeReviewedTabs(fake.api, review, allIds(review), NOW);

    expect(result).toEqual({ status: "closed", count: 2 });
    expect(fake.ids()).toEqual([1]);
  });

  it("確認中にタブを表示して未使用でなくなったら、何も閉じずに選び直してもらう", async () => {
    const fake = fakeApi([
      { id: 1, url: A, lastAccessed: old },
      { id: 2, url: B, lastAccessed: old },
    ]);
    const review: TabReview = {
      kind: "unused",
      candidates: await findReviewCandidates(fake.api, "unused", NOW),
    };
    fake.update(1, { lastAccessed: NOW });

    const result = await closeReviewedTabs(fake.api, review, allIds(review), NOW);

    expect(result).toEqual({
      status: "changed",
      review: { kind: "unused", candidates: [{ id: 2, url: B, title: B, lastAccessed: old }] },
      selectedIds: new Set([2]),
    });
    expect(fake.remove).not.toHaveBeenCalled();
    expect(fake.ids()).toEqual([1, 2]);
  });

  it("確認中にURLが変わったタブがあれば、何も閉じない", async () => {
    const fake = fakeApi([
      { id: 1, url: A },
      { id: 2, url: A },
    ]);
    const review: TabReview = {
      kind: "duplicates",
      candidates: await findReviewCandidates(fake.api, "duplicates", NOW),
    };
    fake.update(2, { url: B });

    const result = await closeReviewedTabs(fake.api, review, allIds(review), NOW);

    expect(result).toMatchObject({ status: "changed", selectedIds: new Set() });
    expect(fake.remove).not.toHaveBeenCalled();
  });

  it("候補は出した種類と同じ集め方で照合する（未使用の候補を重複として照合しない）", async () => {
    // 1 は未使用だが重複ではない。重複の集め方で照合すると「状態が変わった」になってしまう
    const fake = fakeApi([
      { id: 1, url: A, lastAccessed: old },
      { id: 2, url: B, lastAccessed: recent },
    ]);
    const review: TabReview = {
      kind: "unused",
      candidates: await findReviewCandidates(fake.api, "unused", NOW),
    };

    const result = await closeReviewedTabs(fake.api, review, allIds(review), NOW);

    expect(result).toEqual({ status: "closed", count: 1 });
    expect(fake.ids()).toEqual([2]);
  });

  it("何も選んでいなければ、何もしない", async () => {
    const fake = fakeApi([{ id: 1, url: A, lastAccessed: old }]);
    const review: TabReview = {
      kind: "unused",
      candidates: await findReviewCandidates(fake.api, "unused", NOW),
    };

    expect(await closeReviewedTabs(fake.api, review, new Set(), NOW)).toEqual({
      status: "closed",
      count: 0,
    });
    expect(fake.remove).not.toHaveBeenCalled();
  });

  it("タブを閉じられなければエラーを投げる", async () => {
    const fake = fakeApi([
      { id: 1, url: A },
      { id: 2, url: A },
    ]);
    fake.remove.mockRejectedValueOnce(new Error("No tab with id: 2"));
    const review: TabReview = {
      kind: "duplicates",
      candidates: await findReviewCandidates(fake.api, "duplicates", NOW),
    };

    await expect(closeReviewedTabs(fake.api, review, allIds(review), NOW)).rejects.toThrow(
      "No tab with id",
    );
  });
});
