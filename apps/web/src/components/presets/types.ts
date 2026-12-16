/** サイトアイコンの形。モック用 */
export type PresetIconKind = "classroom" | "drive" | "portal";

/**
 * モック用の仮の形。docs/db-design.md の Preset { id, name, urls[] } にない項目
 * （説明文・有効・タイトル・タグ）を含むため、機能をつなぐとき（#5）に見直す
 */
export type PresetTabMock = {
  id: string;
  icon: PresetIconKind;
  title: string;
  url: string;
  tag: string;
};

export type PresetMock = {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  tabs: PresetTabMock[];
};
