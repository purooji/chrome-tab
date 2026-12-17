type HeaderProps = {
  onLogout: () => void;
};

export function Header({ onLogout }: HeaderProps) {
  return (
    <header className="flex h-17 shrink-0 items-center border-b border-line bg-white px-10">
      <div className="flex items-center gap-3">
        <img src="/logo-128.png" alt="" width={34} height={34} className="size-8.5" />
        <span className="text-2xl font-bold text-ink">Protab</span>
      </div>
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
