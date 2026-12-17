import { siteTone } from "./site";

type PresetSiteIconProps = {
  host: string;
  size?: "md" | "sm";
};

/** サイトの頭文字のアイコン。色はドメインごとに決まる */
export function PresetSiteIcon({ host, size = "md" }: PresetSiteIconProps) {
  const sizeClass =
    size === "md" ? "size-7 rounded-md text-[13px]" : "size-6 rounded-md text-[11px]";
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center font-bold ${sizeClass} ${siteTone(host)}`}
    >
      {host.charAt(0).toUpperCase()}
    </span>
  );
}
