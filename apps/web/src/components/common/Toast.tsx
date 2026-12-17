import { CircleCheck, Undo2 } from "lucide-react";
import { useEffect, useRef } from "react";

export type ToastState = {
  message: string;
  /** 「元に戻す」など。無いときはメッセージだけ出す */
  action?: { label: string; onClick: () => void };
};

type ToastProps = ToastState & {
  onClose: () => void;
};

const AUTO_CLOSE_MS = 6000;

/** 画面の右下に少しの間だけ出す通知 */
export function Toast({ message, action, onClose }: ToastProps) {
  // onClose が描画のたびに変わってもタイマーをやり直さないよう、最新の値だけを覚えておく
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // biome-ignore lint/correctness/useExhaustiveDependencies: message が変わったときに表示時間をやり直す
  useEffect(() => {
    const timer = setTimeout(() => onCloseRef.current(), AUTO_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <div
      role="status"
      className="fixed right-6 bottom-6 z-50 flex items-center gap-3.5 rounded-xl bg-ink py-3 pr-3.5 pl-4 text-sm text-white shadow-[0_10px_24px_rgba(0,0,0,0.25)]"
    >
      <CircleCheck size={18} aria-hidden="true" />
      {message}
      {action ? (
        <button
          type="button"
          onClick={() => {
            action.onClick();
            onClose();
          }}
          className="flex items-center gap-1 rounded-md px-1.5 py-1 font-bold text-[#9fe0bd] hover:bg-white/10"
        >
          <Undo2 size={15} aria-hidden="true" />
          {action.label}
        </button>
      ) : null}
    </div>
  );
}
