import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  /** タイトルの右側に置くボタンなど */
  actions?: ReactNode;
};

export function PageHeader({ title, actions }: PageHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h1 className="text-[28px] font-bold text-ink">{title}</h1>
      {actions ? <div className="flex shrink-0 items-center gap-2.5">{actions}</div> : null}
    </div>
  );
}
