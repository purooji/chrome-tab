import { Ellipsis, type LucideIcon } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";

export type MenuItem = {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  /** 削除など、元に戻しにくい操作は赤で出す */
  danger?: boolean;
  /** この項目の上に区切り線を引く */
  separatorBefore?: boolean;
};

type MenuProps = {
  /** ボタンの読み上げ用の名前（例：「授業用のメニュー」） */
  label: string;
  items: MenuItem[];
};

/** 「…」ボタンと、押すと出るメニュー */
export function Menu({ label, items }: MenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    // 開いたら先頭の項目にフォーカスを移し、キーボードでも選べるようにする
    menuRef.current?.querySelector("button")?.focus();

    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex size-8.5 items-center justify-center rounded-lg text-muted hover:bg-canvas ${
          open ? "bg-canvas" : ""
        }`}
      >
        <Ellipsis size={18} aria-hidden="true" />
      </button>
      {open ? (
        <div
          ref={menuRef}
          role="menu"
          className="absolute top-10 right-0 z-20 w-55 rounded-xl border border-line bg-white p-1.5 shadow-[0_12px_28px_rgba(23,35,28,0.16)]"
        >
          {items.map(({ label: itemLabel, icon: Icon, onSelect, danger, separatorBefore }) => (
            <Fragment key={itemLabel}>
              {separatorBefore ? <div className="mx-0.5 my-1 h-px bg-line" /> : null}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onSelect();
                }}
                className={`flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm hover:bg-canvas focus:bg-canvas focus:outline-none ${
                  danger ? "text-danger" : "text-ink"
                }`}
              >
                <Icon size={16} aria-hidden="true" />
                {itemLabel}
              </button>
            </Fragment>
          ))}
        </div>
      ) : null}
    </div>
  );
}
