// 見た目を確認するためのダミーデータ。機能をつなぐとき（#6, #7）に実データへ置き換える
import type { PreviewItem, TabGroup } from "../components/organize/types";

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

export const tabGroups: TabGroup[] = [
  {
    domain: "docs.google.com",
    tabs: [
      {
        id: "report",
        kind: "doc",
        title: "レポート課題｜Google Docs",
        url: "docs.google.com/document/d/1Jx7k…",
        lastAccess: "今日 10:42",
        openDays: 3,
        duplicated: true,
        selected: true,
      },
      {
        id: "presentation",
        kind: "doc",
        title: "グループ発表資料",
        url: "docs.google.com/document/d/1Gy2p…",
        lastAccess: "今日 09:18",
        openDays: 4,
      },
      {
        id: "seminar",
        kind: "doc",
        title: "ゼミ発表メモ",
        url: "docs.google.com/document/d/1Ss4w…",
        lastAccess: "昨日 18:36",
        openDays: 6,
      },
      {
        id: "lecture-note",
        kind: "doc",
        title: "講義ノート",
        url: "docs.google.com/document/d/1Kz8r…",
        lastAccess: "8日前 14:10",
        openDays: 8,
        unusedDays: 8,
        selected: true,
      },
    ],
  },
  {
    domain: "classroom.google.com",
    tabs: [
      {
        id: "media",
        kind: "class",
        title: "メディア論｜授業ページ",
        url: "classroom.google.com/c/MTQ4ND…",
        lastAccess: "今日 10:26",
        openDays: 2,
      },
      {
        id: "assignment",
        kind: "class",
        title: "課題ページ",
        url: "classroom.google.com/w/MTE0Mj…",
        lastAccess: "今日 08:54",
        openDays: 3,
        duplicated: true,
      },
      {
        id: "design",
        kind: "class",
        title: "デザイン演習｜配布資料",
        url: "classroom.google.com/c/MTU2Mj…",
        lastAccess: "昨日 16:20",
        openDays: 5,
      },
      {
        id: "next-week",
        kind: "class",
        title: "来週の提出物",
        url: "classroom.google.com/c/MTY0MT…",
        lastAccess: "3日前 11:14",
        openDays: 6,
      },
    ],
  },
  {
    domain: "portal.univ-example.ac.jp",
    tabs: [
      {
        id: "news",
        kind: "web",
        title: "学生ポータル｜お知らせ",
        url: "portal.univ-example.ac.jp/student/news/…",
        lastAccess: "今日 09:55",
        openDays: 5,
      },
      {
        id: "courses",
        kind: "web",
        title: "履修登録・確認",
        url: "portal.univ-example.ac.jp/student/courses/…",
        lastAccess: "昨日 13:48",
        openDays: 6,
      },
      {
        id: "timetable",
        kind: "web",
        title: "時間割｜春学期",
        url: "portal.univ-example.ac.jp/student/timetable/…",
        lastAccess: "4日前 09:12",
        openDays: 7,
      },
      {
        id: "library",
        kind: "web",
        title: "図書館検索",
        url: "portal.univ-example.ac.jp/library/search/…",
        lastAccess: "11日前 15:24",
        openDays: 11,
        unusedDays: 11,
      },
    ],
  },
];

/** サイドバーの件数バッジ用の仮の値（実際のタブの数とつなぐまでの仮置き） */
export const tabCounts = {
  open: 12,
  duplicates: 3,
  unused: 5,
};
