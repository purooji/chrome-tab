import { describe, expect, it } from "vitest";
import {
  clampPage,
  gridRows,
  pageCount,
  pageItems,
  pageStepFromDelta,
} from "../utils/preset-pages";

const items = Array.from({ length: 11 }, (_, i) => i + 1);

describe("pageCount / pageItems", () => {
  it("9個ずつに分ける", () => {
    expect(pageCount(11)).toBe(2);
    expect(pageCount(9)).toBe(1);
    expect(pageCount(0)).toBe(1);
    expect(pageItems(items, 0)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(pageItems(items, 1)).toEqual([10, 11]);
  });

  it("範囲の外のページは、端のページにする", () => {
    expect(clampPage(5, 11)).toBe(1);
    expect(clampPage(-1, 11)).toBe(0);
    expect(pageItems(items, 9)).toEqual([10, 11]);
  });
});

describe("gridRows", () => {
  it("1ページ目に合わせた行数（最大3行）", () => {
    expect(gridRows(0)).toBe(1);
    expect(gridRows(3)).toBe(1);
    expect(gridRows(4)).toBe(2);
    expect(gridRows(11)).toBe(3);
  });
});

describe("pageStepFromDelta", () => {
  it("横の動きを優先して、次・前のページを決める", () => {
    expect(pageStepFromDelta(80, 10)).toBe(1);
    expect(pageStepFromDelta(-80, 10)).toBe(-1);
  });
  it("横の動きが無ければ縦のホイールを使う", () => {
    expect(pageStepFromDelta(0, 60)).toBe(1);
    expect(pageStepFromDelta(0, -60)).toBe(-1);
  });
  it("小さな動きは無視する", () => {
    expect(pageStepFromDelta(10, 5)).toBe(0);
  });
});
