// 見た目を確認するためのダミーデータ。機能をつなぐとき（#6, #7）に実データへ置き換える
import type { PreviewItem } from "../components/organize/types";

export const duplicateTabs: PreviewItem[] = [
  { id: "report", kind: "doc", title: "レポート課題｜Google Docs・2件", domain: "docs.google.com" },
  { id: "assignment", kind: "class", title: "課題ページ・2件", domain: "classroom.google.com" },
];

export const unusedTabs: PreviewItem[] = [
  { id: "lecture-note", kind: "doc", title: "講義ノート｜8日未使用", domain: "docs.google.com" },
  {
    id: "library",
    kind: "web",
    title: "図書館検索｜11日未使用",
    domain: "portal.univ-example.ac.jp",
  },
  { id: "others", kind: "more", title: "ほか3件" },
];

export const similarTabs: PreviewItem[] = [
  { id: "report", kind: "doc", title: "レポート課題｜Google Docs", domain: "docs.google.com" },
  { id: "presentation", kind: "doc", title: "グループ発表資料", domain: "docs.google.com" },
  { id: "media", kind: "class", title: "メディア論｜授業ページ", domain: "classroom.google.com" },
];
