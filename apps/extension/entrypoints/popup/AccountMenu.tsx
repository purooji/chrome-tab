import { LogOut, Settings, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Props = {
  email: string | undefined;
  /** 設定ページが無いとき（本番のWebアプリが未公開）は null */
  onOpenSettings: (() => void) | null;
  onLogout: () => void;
};

/** ヘッダー右のアカウントのアイコンと、押すと出るメニュー */
export default function AccountMenu({ email, onOpenSettings, onLogout }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector("button")?.focus();
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div className="account" ref={rootRef}>
      <button
        type="button"
        className="avatar"
        aria-label="アカウントのメニュー"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((previous) => !previous)}
      >
        <UserRound size={18} aria-hidden="true" />
      </button>
      {open ? (
        <div className="account-menu" role="menu" ref={menuRef}>
          <p className="account-menu-user">
            <span>ログイン中</span>
            <strong>{email ?? "Googleアカウント"}</strong>
          </p>
          {onOpenSettings ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenSettings();
              }}
            >
              <Settings size={17} aria-hidden="true" />
              設定ページを開く
            </button>
          ) : null}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
          >
            <LogOut size={17} aria-hidden="true" />
            ログアウト
          </button>
        </div>
      ) : null}
    </div>
  );
}
