import { siteInitial, usableFaviconUrl } from "@tab-tidy/shared";
import { useState } from "react";

type Props = {
  /** タブのURL（ファビコンが無いときの頭文字に使う） */
  url: string;
  /** Chromeが覚えているタブのファビコン */
  favIconUrl?: string;
  /** ファビコンの画像に付けるクラス */
  imageClassName: string;
  /** 頭文字に付けるクラス */
  initialClassName: string;
  /** 画像の大きさ（px） */
  size: number;
};

/**
 * サイトのファビコン（#102）。無いとき・読み込めなかったときは、サイトの頭文字を出す。
 * ポップアップの検索・重複の確認と、サイドパネルの一覧で使う
 */
export function SiteIcon({ url, favIconUrl, imageClassName, initialClassName, size }: Props) {
  const src = usableFaviconUrl(favIconUrl);
  // 読み込めなかった画像。タブのファビコンが変わったら、もう一度読んでみる
  const [failedSrc, setFailedSrc] = useState<string>();
  if (src && src !== failedSrc) {
    return (
      <img
        className={imageClassName}
        src={src}
        alt=""
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(src)}
      />
    );
  }
  return (
    <span className={initialClassName} aria-hidden="true">
      {siteInitial(url)}
    </span>
  );
}
