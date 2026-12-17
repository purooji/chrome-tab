import { isAllowedTabUrl } from "@tab-tidy/shared";

/** プリセットに追加しようとしているURLを確かめる。追加してよければ null、だめなら理由を返す */
export function checkNewUrl(url: string, currentUrls: readonly string[]): string | null {
  if (!isAllowedTabUrl(url)) {
    return "http:// か https:// で始まるURLを入れてください";
  }
  if (currentUrls.includes(url)) {
    return "このURLはもう入っています";
  }
  return null;
}
