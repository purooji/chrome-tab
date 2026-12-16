/** 1件のプリセットの編集中の状態。保存前（新規作成直後）はidがnull */
export type PresetDraft = {
  localId: string;
  id: string | null;
  name: string;
  urls: string[];
};
