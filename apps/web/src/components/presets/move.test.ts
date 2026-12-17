import { describe, expect, it } from "vitest";
import { dropTarget, moveItem } from "./move";

describe("moveItem", () => {
  it("要素を後ろへ動かす", () => {
    expect(moveItem(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
  });

  it("要素を前へ動かす", () => {
    expect(moveItem(["a", "b", "c", "d"], 3, 1)).toEqual(["a", "d", "b", "c"]);
  });

  it("元の配列は変えない", () => {
    const items = ["a", "b"];
    moveItem(items, 0, 1);
    expect(items).toEqual(["a", "b"]);
  });
});

describe("dropTarget", () => {
  it("自分より後ろに落としたときは、自分が抜けた分だけ前にずれる", () => {
    expect(dropTarget(0, 3)).toBe(2);
    expect(dropTarget(1, 4)).toBe(3);
  });

  it("自分より前に落としたときは、そのままの位置", () => {
    expect(dropTarget(3, 1)).toBe(1);
  });

  it("自分のすぐ前後に落としたときは動かない", () => {
    expect(dropTarget(2, 2)).toBe(2);
    expect(dropTarget(2, 3)).toBe(2);
  });
});
