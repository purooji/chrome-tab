import {
  ArrowRight,
  FolderPlus,
  Layers,
  LayoutGrid,
  type LucideIcon,
  Search,
  Shield,
  X,
} from "lucide-react";
import type { ReactNode } from "react";

type Step = {
  title: string;
  description: string;
  icon: LucideIcon;
  /** 関係するページへのリンク（無いステップもある） */
  link?: { label: string; href: string };
};

const steps: Step[] = [
  {
    title: "ポップアップを開く",
    description: "ツールバーの Protab アイコンを押すと、整理ボタンとプリセットが出てきます。",
    icon: LayoutGrid,
  },
  {
    title: "プリセットを作る",
    description: "いつも一緒に開くページをまとめます。次からはワンクリックで全部開けます。",
    icon: FolderPlus,
    link: { label: "プリセットを作る", href: "#presets" },
  },
  {
    title: "タブを整理する",
    description: "重複しているタブや見ていないタブを、確認してから閉じられます。",
    icon: Layers,
    link: { label: "タブの整理を開く", href: "#organize/open" },
  },
];

type Question = { question: string; answer: ReactNode };

const questions: Question[] = [
  {
    question: "「見ていないタブ」はどう数えるの？",
    answer: (
      <>
        最後に「見た」ときからの日数で数えます。タブを切り替えるときに通り過ぎただけでは「見た」にならず、決めた時間（はじめは1分）以上画面に表示したときだけ「見た」と数えます。何日で「見ていないタブ」に入れるか、何分表示したら「見た」とするかは、
        <a href="#settings" className="font-bold text-brand underline-offset-2 hover:underline">
          一般設定
        </a>
        で変えられます。
      </>
    ),
  },
  {
    question: "絶対に閉じたくないタブは？",
    answer: (
      <>
        タブの整理の「開いているタブ」で
        <Shield size={14} aria-hidden="true" className="mx-0.5 inline align-[-2px]" />
        「守る」を押すと、そのサイトを「いつも守るサイト」として覚えます。守ったサイトのタブは、タブの整理でも、ポップアップやサイドパネルの整理でも閉じません。守るのをやめるときは、「いつも守るサイト」の一覧で
        <X size={14} aria-hidden="true" className="mx-0.5 inline align-[-2px]" />
        を押します。
      </>
    ),
  },
  {
    question: "開いているタブを探すには？",
    answer: (
      <>
        ポップアップの
        <Search size={14} aria-hidden="true" className="mx-0.5 inline align-[-2px]" />
        検索欄に入力します。タイトルやURLのほか、「スライド」「スプシ」のようなサービス名や、タブグループの名前でも探せます。ひらがな・カタカナや全角・半角の違いは気にしなくて大丈夫です。
      </>
    ),
  },
  {
    question: "似たタブをグループにまとめたい",
    answer: (
      <>
        <a href="#settings" className="font-bold text-brand underline-offset-2 hover:underline">
          一般設定
        </a>
        で「同じサイトをグループにまとめる」をオンにすると、ポップアップの「整理する」やタブの整理の「似たタブを並べる」で、同じサイトのタブがグループにまとまります。
      </>
    ),
  },
  {
    question: "間違えて閉じてしまったら？",
    answer:
      "閉じた直後に出る「元に戻す」か、タブの整理ページの「直前の整理を元に戻す」で開き直せます。",
  },
];

/** 使い方。はじめて使う人向けに、3つのステップとよくある質問を出す */
export function HelpPage() {
  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="help-steps-heading">
        <h2 id="help-steps-heading" className="sr-only">
          3つのステップではじめる
        </h2>
        {/* 3枚のカードの絵とリンクの高さを揃えるため、行を subgrid で共有する */}
        <ol className="grid gap-x-4 gap-y-4 min-[1100px]:grid-cols-3">
          {steps.map(({ title, description, icon: Icon, link }, index) => (
            <li
              key={title}
              className="row-span-5 grid grid-rows-subgrid gap-3 rounded-2xl border border-line bg-white p-5"
            >
              <span
                aria-hidden="true"
                className="flex size-9 items-center justify-center rounded-full bg-brand text-base font-bold text-white"
              >
                {index + 1}
              </span>
              <h3 className="text-[17px] font-bold text-ink">
                <span className="sr-only">ステップ{index + 1}：</span>
                {title}
              </h3>
              <p className="text-sm leading-relaxed text-muted">{description}</p>
              <div className="flex h-28 items-center justify-center rounded-xl bg-canvas text-brand">
                <Icon size={36} strokeWidth={1.75} aria-hidden="true" />
              </div>
              {link ? (
                <a
                  href={link.href}
                  className="flex w-fit items-center gap-1 text-sm font-bold text-brand underline-offset-2 hover:underline"
                >
                  {link.label}
                  <ArrowRight size={15} aria-hidden="true" />
                </a>
              ) : (
                <span aria-hidden="true" />
              )}
            </li>
          ))}
        </ol>
      </section>

      <section
        aria-labelledby="help-faq-heading"
        className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-6"
      >
        <h2 id="help-faq-heading" className="text-lg font-bold text-ink">
          よくある質問
        </h2>
        <div className="flex flex-col gap-4">
          {questions.map(({ question, answer }) => (
            <div key={question} className="flex flex-col gap-1.5">
              <h3 className="text-[15px] font-bold text-ink">{question}</h3>
              <p className="text-sm leading-relaxed text-muted">{answer}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
