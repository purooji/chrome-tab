// ポップアップのプリセットを、9個（3列×3行）ずつのページに分ける（#69）

/** 1ページに出すプリセットの数。Webの「並び順を変更」の線（9個ごと）と揃える */
export const PRESETS_PER_PAGE = 9;
export const PRESET_COLUMNS = 3;

export function pageCount(total: number, perPage = PRESETS_PER_PAGE): number {
  return Math.max(1, Math.ceil(total / perPage));
}

/** ページ番号（0始まり）を、0〜最後のページの範囲に収める */
export function clampPage(page: number, total: number, perPage = PRESETS_PER_PAGE): number {
  return Math.min(Math.max(0, page), pageCount(total, perPage) - 1);
}

export function pageItems<T>(items: readonly T[], page: number, perPage = PRESETS_PER_PAGE): T[] {
  const start = clampPage(page, items.length, perPage) * perPage;
  return items.slice(start, start + perPage);
}

/**
 * プリセットの欄の行数。ページを切り替えても高さが変わらないよう、
 * 1ページ目に合わせる（9個以上なら3行、それより少なければ必要な行数）
 */
export function gridRows(total: number): number {
  return Math.max(
    1,
    Math.min(PRESETS_PER_PAGE / PRESET_COLUMNS, Math.ceil(total / PRESET_COLUMNS)),
  );
}

/**
 * ホイール・スワイプの移動量から、どちらのページへ動くかを決める。
 * 横の動きを優先し、無ければ縦のホイールを使う。小さな動きは無視する
 */
export function pageStepFromDelta(deltaX: number, deltaY: number, threshold = 30): -1 | 0 | 1 {
  const delta = Math.abs(deltaX) >= Math.abs(deltaY) ? deltaX : deltaY;
  if (Math.abs(delta) < threshold) return 0;
  return delta > 0 ? 1 : -1;
}
