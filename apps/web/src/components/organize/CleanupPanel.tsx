import { CircleCheck, Lock } from "lucide-react";
import { useState } from "react";
import { PresetSiteIcon } from "../presets/PresetSiteIcon";
import { hostOf } from "../presets/site";
import type { OpenTab, RowStatus } from "./types";

export type CleanupGroup = {
  key: string;
  /** まとまりの見出し（重複しているタブのときだけ） */
  title?: string;
  tabs: OpenTab[];
};

type CleanupPanelProps = {
  title: string;
  description: string;
  groups: CleanupGroup[];
  /** 最初からチェックを入れておくタブ */
  initialChecked: readonly string[];
  isProtected: (tab: OpenTab) => boolean;
  /** 行の右に出す説明（例：「今日 10:42に表示」「11日見ていない」） */
  describe: (tab: OpenTab) => string;
  emptyMessage: string;
  onClose: (ids: string[]) => void;
};

const statusChip: Record<RowStatus, { label: string; className: string }> = {
  close: { label: "閉じる", className: "bg-danger text-white" },
  keep: { label: "残す", className: "bg-canvas text-ink" },
  protected: { label: "守る", className: "bg-brand text-white" },
};

function StatusChip({ status }: { status: RowStatus }) {
  const { label, className } = statusChip[status];
  return (
    <span
      className={`flex h-6 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-bold ${className}`}
    >
      {status === "protected" ? <Lock size={11} aria-hidden="true" /> : null}
      {label}
    </span>
  );
}

/**
 * 「重複しているタブ」「見ていないタブ」の中身。
 * チェックしたタブ＝閉じる、外したタブ＝残す、守っているタブ＝チェックできない。
 */
export function CleanupPanel({
  title,
  description,
  groups,
  initialChecked,
  isProtected,
  describe,
  emptyMessage,
  onClose,
}: CleanupPanelProps) {
  const [checked, setChecked] = useState<ReadonlySet<string>>(() => new Set(initialChecked));

  const allTabs = groups.flatMap((group) => group.tabs);
  const statusOf = (tab: OpenTab): RowStatus =>
    isProtected(tab) ? "protected" : checked.has(tab.id) ? "close" : "keep";
  const closing = allTabs.filter((tab) => statusOf(tab) === "close");
  const keepCount = allTabs.filter((tab) => statusOf(tab) === "keep").length;
  const protectedCount = allTabs.length - closing.length - keepCount;

  const toggle = (id: string) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  if (allTabs.length === 0) {
    return (
      <section className="flex flex-col items-center gap-2 rounded-2xl border border-line bg-white px-6 py-12 text-center">
        <span
          aria-hidden="true"
          className="flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand"
        >
          <CircleCheck size={24} />
        </span>
        <h2 className="text-base font-bold text-ink">整理するタブはありません</h2>
        <p className="text-sm text-muted">{emptyMessage}</p>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h2 className="text-lg font-bold text-ink">{title}</h2>
          <p className="text-[13px] text-muted">{description}</p>
        </div>
        <dl className="flex items-center gap-x-2 gap-y-1 text-[13px] text-muted">
          <dt>
            <StatusChip status="close" />
          </dt>
          <dd className="mr-2">チェックしたタブ</dd>
          <dt>
            <StatusChip status="keep" />
          </dt>
          <dd className="mr-2">チェックを外したタブ</dd>
          <dt>
            <StatusChip status="protected" />
          </dt>
          <dd>絶対に閉じない</dd>
        </dl>
      </div>

      <div className="overflow-hidden rounded-xl border border-line">
        {groups.map((group, groupIndex) => (
          <section key={group.key} aria-label={group.title}>
            {group.title ? (
              <h3
                className={`flex h-11 items-center gap-2.5 bg-sidebar px-4 text-[15px] font-bold text-ink ${
                  groupIndex > 0 ? "border-t border-line" : ""
                }`}
              >
                <span className="truncate">{group.title}</span>
                <span className="shrink-0 rounded-full bg-danger-soft px-2 text-xs text-danger">
                  {group.tabs.length}つ
                </span>
              </h3>
            ) : null}
            <ul>
              {group.tabs.map((tab, tabIndex) => {
                const status = statusOf(tab);
                const isFirstRow = !group.title && groupIndex === 0 && tabIndex === 0;
                return (
                  <li key={tab.id} className={isFirstRow ? "" : "border-t border-line"}>
                    <label
                      className={`flex min-h-15 items-center gap-3 px-4 py-2 ${
                        status === "close"
                          ? "cursor-pointer bg-danger-soft/60"
                          : status === "protected"
                            ? "bg-brand-soft/40"
                            : "cursor-pointer bg-white hover:bg-sidebar"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={status === "close"}
                        disabled={status === "protected"}
                        onChange={() => toggle(tab.id)}
                        aria-describedby={`status-${tab.id}`}
                        className="size-5 shrink-0 accent-danger disabled:opacity-40"
                      />
                      <PresetSiteIcon host={hostOf(tab.url)} faviconUrl={tab.favIconUrl} />
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block truncate text-sm font-bold ${
                            status === "close" ? "text-muted line-through" : "text-ink"
                          }`}
                        >
                          {tab.title}
                        </span>
                        <span className="block truncate text-[13px] text-muted">
                          {tab.url.replace(/^https?:\/\//, "")}
                        </span>
                      </span>
                      <span className="shrink-0 text-[13px] text-muted">{describe(tab)}</span>
                      <span id={`status-${tab.id}`} className="flex w-16 justify-end">
                        <StatusChip status={status} />
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <div className="flex items-center gap-3 rounded-xl border border-line px-5 py-3.5">
        <p className="flex-1 text-[15px] text-ink" aria-live="polite">
          <strong className="text-danger">{closing.length}件</strong>のタブを閉じます。
          <span className="text-muted">
            残す {keepCount}件{protectedCount > 0 ? `・守る ${protectedCount}件` : ""}
          </span>
        </p>
        <button
          type="button"
          onClick={() => setChecked(new Set())}
          disabled={closing.length === 0}
          className="h-11 rounded-lg border border-line bg-white px-5 text-[15px] font-bold text-ink hover:bg-canvas disabled:opacity-50"
        >
          すべて残す
        </button>
        <button
          type="button"
          onClick={() => onClose(closing.map((tab) => tab.id))}
          disabled={closing.length === 0}
          className="h-11 rounded-lg bg-danger px-6 text-[15px] font-bold text-white hover:brightness-95 disabled:opacity-50"
        >
          {closing.length}件を閉じる
        </button>
      </div>
    </section>
  );
}
