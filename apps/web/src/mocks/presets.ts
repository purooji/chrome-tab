// 見た目を確認するためのダミーデータ。機能をつなぐとき（#5）に実データへ置き換える
import type { PresetMock } from "../components/presets/types";

export const classPreset: PresetMock = {
  id: "class",
  name: "授業用",
  description: "授業で使うサイトをまとめて開く",
  enabled: true,
  tabs: [
    {
      id: "classroom",
      icon: "classroom",
      title: "Google Classroom",
      url: "classroom.google.com",
      tag: "授業",
    },
    { id: "drive", icon: "drive", title: "Google Drive", url: "drive.google.com", tag: "資料" },
    {
      id: "portal",
      icon: "portal",
      title: "大学ポータル",
      url: "portal.univ-example.ac.jp",
      tag: "学内",
    },
  ],
};
