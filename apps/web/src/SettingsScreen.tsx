import type { ComponentType } from "react";
import { ComingSoon } from "./components/layout/ComingSoon";
import { PageHeader } from "./components/layout/PageHeader";
import { SettingsLayout } from "./components/layout/SettingsLayout";
import { type PageId, useCurrentPage } from "./hooks/useCurrentPage";
import { OrganizePage } from "./pages/OrganizePage";
import { PresetsPage } from "./pages/PresetsPage";

type Page = {
  title: string;
  Content: ComponentType;
};

// まだ作っていないページは ComingSoon を表示する（ページごとのissueで作り替える）
const pages: Record<PageId, Page> = {
  presets: { title: "プリセット", Content: PresetsPage },
  "presets/order": { title: "プリセットの並び順", Content: ComingSoon },
  "organize/open": { title: "タブの整理", Content: OrganizePage },
  "organize/duplicates": { title: "タブの整理", Content: ComingSoon },
  "organize/unused": { title: "タブの整理", Content: ComingSoon },
  settings: { title: "一般設定", Content: ComingSoon },
  help: { title: "使い方", Content: ComingSoon },
};

type SettingsScreenProps = {
  errorMessage: string | null;
  onLogout: () => void;
};

/** ログイン後の画面。URLに合わせて表示するページを切り替える */
export function SettingsScreen({ errorMessage, onLogout }: SettingsScreenProps) {
  const currentPage = useCurrentPage();
  const { title, Content } = pages[currentPage];

  return (
    <SettingsLayout currentPage={currentPage} onLogout={onLogout}>
      {errorMessage ? (
        <p role="alert" className="mb-4 text-sm text-danger">
          {errorMessage}
        </p>
      ) : null}
      <PageHeader title={title} />
      <div className="mt-5">
        <Content />
      </div>
    </SettingsLayout>
  );
}
