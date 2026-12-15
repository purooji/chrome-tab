import type { ReactNode } from "react";
import type { PageId } from "../../hooks/useCurrentPage";
import { Header } from "./Header";
import { PageHeader } from "./PageHeader";
import { Sidebar } from "./Sidebar";

type SettingsLayoutProps = {
  currentPage: PageId;
  breadcrumb: string;
  title: string;
  description: string;
  onLogout: () => void;
  children: ReactNode;
};

export function SettingsLayout({
  currentPage,
  breadcrumb,
  title,
  description,
  onLogout,
  children,
}: SettingsLayoutProps) {
  return (
    <div className="flex h-screen flex-col">
      <Header onLogout={onLogout} />
      <div className="flex min-h-0 flex-1">
        <Sidebar currentPage={currentPage} />
        <main className="min-w-0 flex-1 overflow-y-auto bg-canvas px-12 py-8">
          <PageHeader breadcrumb={breadcrumb} title={title} description={description} />
          <div className="mt-5">{children}</div>
        </main>
      </div>
    </div>
  );
}
