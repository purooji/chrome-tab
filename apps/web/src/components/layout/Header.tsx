type HeaderProps = {
  onLogout: () => void;
};

export function Header({ onLogout }: HeaderProps) {
  return (
    <header className="flex h-17 shrink-0 items-center border-b border-line bg-white px-10">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-8.5 items-center justify-center rounded-lg bg-brand text-lg font-bold text-white"
        >
          T
        </span>
        <span className="text-2xl font-bold text-ink">tabloom</span>
      </div>
      <p className="ml-3.5 border-l border-line py-1 pl-3.5 text-[13px] text-muted">
        Chrome 拡張機能の設定
      </p>
      <button
        type="button"
        onClick={onLogout}
        className="ml-auto rounded-lg border border-line px-4 py-2 text-[13px] text-ink hover:bg-canvas"
      >
        ログアウト
      </button>
    </header>
  );
}
