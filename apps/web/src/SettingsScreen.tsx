import type { ComponentType } from "react";
import { PageHeader } from "./components/layout/PageHeader";
import { SettingsLayout } from "./components/layout/SettingsLayout";
import { type PageId, useCurrentPage } from "./hooks/useCurrentPage";
import type { Account } from "./lib/account";
import { GeneralSettingsPage } from "./pages/GeneralSettingsPage";
import { HelpPage } from "./pages/HelpPage";
import { OrganizePage } from "./pages/OrganizePage";
import { PresetsOrderPage } from "./pages/PresetsOrderPage";
import { PresetsPage } from "./pages/PresetsPage";

type Page = {
  title: string;
  Content: ComponentType;
  /** 見出しに操作ボタンを置くページは、見出しも自分で出す */
  hasOwnHeader?: boolean;
};

const OrganizeOpenPage = () => <OrganizePage view="open" />;
const OrganizeDuplicatesPage = () => <OrganizePage view="duplicates" />;
const OrganizeUnusedPage = () => <OrganizePage view="unused" />;

const pages: Record<PageId, Page> = {
  presets: { title: "プリセット", Content: PresetsPage, hasOwnHeader: true },
  "presets/order": { title: "プリセットの並び順", Content: PresetsOrderPage, hasOwnHeader: true },
  "organize/open": { title: "タブの整理", Content: OrganizeOpenPage, hasOwnHeader: true },
  "organize/duplicates": {
    title: "タブの整理",
    Content: OrganizeDuplicatesPage,
    hasOwnHeader: true,
  },
  "organize/unused": { title: "タブの整理", Content: OrganizeUnusedPage, hasOwnHeader: true },
  settings: { title: "一般設定", Content: GeneralSettingsPage },
  help: { title: "使い方", Content: HelpPage },
};

type SettingsScreenProps = {
  errorMessage: string | null;
  account: Account;
  onSwitchAccount: () => void;
  onLogout: () => void;
};

/** ログイン後の画面。URLに合わせて表示するページを切り替える */
export function SettingsScreen({
  errorMessage,
  account,
  onSwitchAccount,
  onLogout,
}: SettingsScreenProps) {
  const currentPage = useCurrentPage();
  const { title, Content, hasOwnHeader } = pages[currentPage];

  return (
    <SettingsLayout
      currentPage={currentPage}
      account={account}
      onSwitchAccount={onSwitchAccount}
      onLogout={onLogout}
    >
      {errorMessage ? (
        <p role="alert" className="mb-4 text-sm text-danger">
          {errorMessage}
        </p>
      ) : null}
      {hasOwnHeader ? (
        <Content />
      ) : (
        <>
          <PageHeader title={title} />
          <div className="mt-5">
            <Content />
          </div>
        </>
      )}
    </SettingsLayout>
  );
}
