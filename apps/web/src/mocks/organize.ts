// 見た目と操作を確認するための仮のタブ。実際のブラウザのタブとつなぐときに置き換える
import type { OpenTab } from "../components/organize/types";

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

/** 画面を開いた時刻から、どれくらい前に見たかで作る */
function ago(ms: number): number {
  return Date.now() - ms;
}

export const mockTabs: OpenTab[] = [
  {
    id: "report-1",
    title: "レポート課題｜Google Docs",
    url: "https://docs.google.com/document/d/1Jx7k/edit",
    lastViewedAt: ago(12 * MINUTE),
  },
  {
    id: "assignment-1",
    title: "課題ページ｜Classroom",
    url: "https://classroom.google.com/c/MTQ4ND/a",
    lastViewedAt: ago(40 * MINUTE),
  },
  {
    id: "media",
    title: "メディア論｜授業ページ",
    url: "https://classroom.google.com/c/MTU2Mj",
    lastViewedAt: ago(75 * MINUTE),
  },
  {
    id: "presentation",
    title: "グループ発表資料",
    url: "https://docs.google.com/presentation/d/1Gy2p/edit",
    lastViewedAt: ago(20 * 60 * MINUTE),
  },
  {
    id: "report-2",
    title: "レポート課題｜Google Docs",
    url: "https://docs.google.com/document/d/1Jx7k/edit",
    lastViewedAt: ago(26 * 60 * MINUTE),
  },
  {
    id: "assignment-2",
    title: "課題ページ｜Classroom",
    url: "https://classroom.google.com/c/MTQ4ND/a",
    lastViewedAt: ago(3 * DAY),
  },
  {
    id: "assignment-3",
    title: "課題ページ｜Classroom",
    url: "https://classroom.google.com/c/MTQ4ND/a/",
    lastViewedAt: ago(4 * DAY),
  },
  {
    id: "scholarship",
    title: "奨学金のお知らせ",
    url: "https://portal.univ-example.ac.jp/news",
    lastViewedAt: ago(7 * DAY + 3 * 60 * MINUTE),
  },
  {
    id: "lecture-note",
    title: "講義ノート",
    url: "https://docs.google.com/document/d/1Kz8r/edit",
    lastViewedAt: ago(8 * DAY),
  },
  {
    id: "mail",
    title: "大学メール｜受信トレイ",
    url: "https://mail.google.com/mail/u/0",
    lastViewedAt: ago(9 * DAY),
  },
  {
    id: "seminar",
    title: "ゼミ資料まとめ",
    url: "https://drive.google.com/drive/folders/1Ss4w",
    lastViewedAt: ago(10 * DAY),
  },
  {
    id: "library",
    title: "図書館検索",
    url: "https://portal.univ-example.ac.jp/library",
    lastViewedAt: ago(11 * DAY),
  },
];

export const mockProtectedSites: string[] = ["mail.google.com"];
