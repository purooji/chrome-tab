import type { Account } from "../../lib/account";
import { AccountMenu } from "./AccountMenu";

type HeaderProps = {
  account: Account;
  onSwitchAccount: () => void;
  onLogout: () => void;
};

export function Header({ account, onSwitchAccount, onLogout }: HeaderProps) {
  return (
    <header className="flex h-17 shrink-0 items-center border-b border-line bg-white px-10">
      <div className="flex items-center gap-3">
        <img src="/logo-128.png" alt="" width={34} height={34} className="size-8.5" />
        <span className="text-2xl font-bold text-ink">Protab</span>
      </div>
      <AccountMenu account={account} onSwitchAccount={onSwitchAccount} onLogout={onLogout} />
    </header>
  );
}
