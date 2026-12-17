import { CircleCheck, Undo2 } from "lucide-react";
import { useEffect, useRef } from "react";

export type PopupToastState = {
  message: string;
  undo?: () => void;
};

const AUTO_CLOSE_MS = 6000;

/** 下に少しの間だけ出す通知。「元に戻す」付きにもできる */
export default function PopupToast({
  message,
  undo,
  onClose,
}: PopupToastState & { onClose: () => void }) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // biome-ignore lint/correctness/useExhaustiveDependencies: message が変わったときに表示時間をやり直す
  useEffect(() => {
    const timer = setTimeout(() => onCloseRef.current(), AUTO_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <div className="toast" role="status">
      <CircleCheck size={18} aria-hidden="true" />
      <span>{message}</span>
      {undo ? (
        <button
          type="button"
          onClick={() => {
            undo();
            onClose();
          }}
        >
          <Undo2 size={15} aria-hidden="true" />
          元に戻す
        </button>
      ) : null}
    </div>
  );
}
