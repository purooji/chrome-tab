import type { ReactNode } from "react";
import { Header } from "./Header";
import { PageHeader } from "./PageHeader";
import { type PageId, Sidebar } from "./Sidebar";

type SettingsLayoutProps = {
  currentPage: PageId;
  breadcrumb: string;
  title: string;
  description: string;
  children: ReactNode;
};

export function SettingsLayout({
  currentPage,
  breadcrumb,
  title,
  description,
  children,
}: SettingsLayoutProps) {
  return (
    <div className="flex h-screen flex-col">
      <Header />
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
