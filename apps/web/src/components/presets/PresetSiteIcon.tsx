import { usableFaviconUrl } from "@tab-tidy/shared";
import { useState } from "react";
import { siteTone } from "./site";

type PresetSiteIconProps = {
  host: string;
  size?: "md" | "sm";
  /** サイトのファビコン（#102）。開いているタブだけが持つ。無い・読めないときは頭文字を出す */
  faviconUrl?: string;
};

/** サイトのアイコン。ファビコンが無いときは頭文字にし、色はドメインごとに決まる */
export function PresetSiteIcon({ host, size = "md", faviconUrl }: PresetSiteIconProps) {
  const src = usableFaviconUrl(faviconUrl);
  // 読み込めなかった画像。タブのファビコンが変わったら、もう一度読んでみる
  const [failedSrc, setFailedSrc] = useState<string>();
  const sizeClass =
    size === "md" ? "size-7 rounded-md text-[13px]" : "size-6 rounded-md text-[11px]";
  if (src && src !== failedSrc) {
    return (
      <span
        aria-hidden="true"
        className={`flex shrink-0 items-center justify-center border border-line bg-white p-1 ${sizeClass}`}
      >
        <img
          src={src}
          alt=""
          className="size-full object-contain"
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src)}
        />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center font-bold ${sizeClass} ${siteTone(host)}`}
    >
      {host.charAt(0).toUpperCase()}
    </span>
  );
}
