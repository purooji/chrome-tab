import type { ReactNode } from "react";
import type { PageId } from "../../hooks/useCurrentPage";
import { Header } from "./Header";
import { Sidebar } from "./Sidebar";

type SettingsLayoutProps = {
  currentPage: PageId;
  onLogout: () => void;
  children: ReactNode;
};

export function SettingsLayout({ currentPage, onLogout, children }: SettingsLayoutProps) {
  return (
    <div className="flex h-screen flex-col">
      <Header onLogout={onLogout} />
      <div className="flex min-h-0 flex-1">
        <Sidebar currentPage={currentPage} />
        <main className="min-w-0 flex-1 overflow-y-auto bg-canvas px-10 py-8">{children}</main>
      </div>
    </div>
  );
}
