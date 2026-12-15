import type { ComponentType } from "react";
import { SettingsLayout } from "./components/layout/SettingsLayout";
import { type PageId, useCurrentPage } from "./hooks/useCurrentPage";
import { OrganizePage } from "./pages/OrganizePage";
import { PresetsPage } from "./pages/PresetsPage";

type Page = {
  breadcrumb: string;
  title: string;
  description: string;
  Content: ComponentType;
};

const pages: Record<PageId, Page> = {
  presets: {
    breadcrumb: "プリセット",
    title: "タブプリセット",
    description: "よく使うタブをまとめて、必要なときにワンクリックで開けます。",
    Content: PresetsPage,
  },
  organize: {
    breadcrumb: "タブの整理",
    title: "タブの整理",
    description: "実行前に対象をプレビュー。確認してから整理できます。",
    Content: OrganizePage,
  },
};

type SettingsScreenProps = {
  errorMessage: string | null;
  onLogout: () => void;
};

/** ログイン後の画面。URLに合わせて表示するページを切り替える */
export function SettingsScreen({ errorMessage, onLogout }: SettingsScreenProps) {
  const currentPage = useCurrentPage();
  const { Content, ...heading } = pages[currentPage];

  return (
    <SettingsLayout currentPage={currentPage} onLogout={onLogout} {...heading}>
      {errorMessage ? (
        <p role="alert" className="mb-4 text-sm text-red-600">
          {errorMessage}
        </p>
      ) : null}
      <Content />
    </SettingsLayout>
  );
}
