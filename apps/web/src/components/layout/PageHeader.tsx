type PageHeaderProps = {
  breadcrumb: string;
  title: string;
  description: string;
};

export function PageHeader({ breadcrumb, title, description }: PageHeaderProps) {
  return (
    <div>
      <nav aria-label="パンくず">
        <ol className="flex items-center gap-2 text-xs text-muted">
          <li>設定</li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="font-bold text-brand-dark">
            {breadcrumb}
          </li>
        </ol>
      </nav>
      <h1 className="mt-3 text-4xl font-bold text-ink">{title}</h1>
      <p className="mt-3 text-sm text-muted">{description}</p>
    </div>
  );
}
