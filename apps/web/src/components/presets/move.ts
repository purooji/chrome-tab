/** 配列の from 番目の要素を to 番目に動かした新しい配列を返す */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) {
    return next;
  }
  next.splice(to, 0, moved);
  return next;
}

/**
 * ドラッグ中の要素を「insertAt 番目の要素の前」に落としたとき、動かした後の位置を返す。
 * insertAt は 0〜要素数（要素数のときは一番最後）。
 */
export function dropTarget(from: number, insertAt: number): number {
  return insertAt > from ? insertAt - 1 : insertAt;
}
