import { Check, ChevronDown, LogOut, RefreshCw } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import type { Account } from "../../lib/account";

type AccountMenuProps = {
  account: Account;
  onSwitchAccount: () => void;
  onLogout: () => void;
};

function Avatar({ account, size }: { account: Account; size: "sm" | "lg" }) {
  // 読み込めなかった画像。アカウントが変わったら、もう一度読んでみる
  const [failedUrl, setFailedUrl] = useState<string>();
  const sizeClass = size === "sm" ? "size-8 text-[13px]" : "size-11 text-[18px]";
  if (account.avatarUrl && account.avatarUrl !== failedUrl) {
    return (
      <img
        src={account.avatarUrl}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(account.avatarUrl)}
        className={`${sizeClass} shrink-0 rounded-full object-cover`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full bg-brand font-bold text-white`}
    >
      {account.initial}
    </span>
  );
}

/**
 * ヘッダー右の、ログイン中のアカウント（#101）。押すとメニューを開き、
 * 別のアカウントへの切り替えとログアウトを選べる。Esc・外側のクリックで閉じ、↑↓で選べる
 */
export function AccountMenu({ account, onSwitchAccount, onLogout }: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  // ↑↓で、メニューの項目を順に選ぶ
  const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const items = [
      ...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []),
    ];
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === "ArrowDown" ? index + 1 : index - 1;
    items[(next + items.length) % items.length]?.focus();
  };

  const choose = (action: () => void) => () => {
    setOpen(false);
    action();
  };

  return (
    <div className="relative ml-auto" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`アカウントのメニュー（${account.email || account.name}でログイン中）`}
        onClick={() => setOpen((previous) => !previous)}
        className={`flex items-center gap-2.5 rounded-full border bg-white py-1 pr-3 pl-1 hover:bg-canvas ${
          open ? "border-brand-line ring-3 ring-brand-soft" : "border-line"
        }`}
      >
        <Avatar account={account} size="sm" />
        <span className="flex min-w-0 flex-col text-left leading-tight">
          <span className="max-w-48 truncate text-[13px] font-bold text-ink">{account.name}</span>
          {account.email ? (
            <span className="max-w-48 truncate text-[11px] text-muted">{account.email}</span>
          ) : null}
        </span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={`shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open ? (
        <div
          ref={menuRef}
          role="menu"
          aria-label="アカウント"
          onKeyDown={moveFocus}
          className="absolute top-[calc(100%+8px)] right-0 z-20 w-75 overflow-hidden rounded-2xl border border-line bg-white shadow-[0_12px_32px_rgba(23,35,28,0.14)]"
        >
          <div className="flex items-center gap-3 p-4">
            <Avatar account={account} size="lg" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-ink">{account.name}</p>
              {account.email ? (
                <p className="truncate text-xs text-muted">{account.email}</p>
              ) : null}
              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-brand">
                <Check size={12} aria-hidden="true" />
                Googleでログイン中
              </p>
            </div>
          </div>
          <div className="border-t border-line p-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={choose(onSwitchAccount)}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-ink outline-brand hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-2 focus-visible:-outline-offset-2"
            >
              <RefreshCw size={17} aria-hidden="true" className="shrink-0" />
              <span className="flex flex-col">
                <span className="text-sm font-bold">別のアカウントに切り替える</span>
                <span className="text-[11px] text-muted">Googleのアカウントを選び直します</span>
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={choose(onLogout)}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-danger outline-brand hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-2 focus-visible:-outline-offset-2"
            >
              <LogOut size={17} aria-hidden="true" className="shrink-0" />
              <span className="text-sm font-bold">ログアウト</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
