import {
  DEFAULT_VIEW_MINUTES,
  type ExtensionSettings,
  UNUSED_TAB_DAY_OPTIONS,
  VIEW_MINUTE_OPTIONS,
} from "@tab-tidy/shared";
import { CalendarClock, ChevronDown, Layers, Timer } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { fetchExtensionSettings, updateExtensionSettings } from "../lib/extension";

type LoadState =
  | { status: "loading" }
  | { status: "ready"; settings: ExtensionSettings }
  /** 拡張機能が入っていない・つながらない */
  | { status: "unavailable" }
  | { status: "error" };

type SaveState = { status: "idle" | "saving" | "saved" } | { status: "error"; message: string };

/** 一般設定。設定は拡張機能の中に保存され、ポップアップの「未使用を削除」などが使う */
export function GeneralSettingsPage() {
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [save, setSave] = useState<SaveState>({ status: "idle" });

  useEffect(() => {
    let cancelled = false;
    fetchExtensionSettings()
      .then((settings) => {
        if (cancelled) return;
        setLoad(settings ? { status: "ready", settings } : { status: "unavailable" });
      })
      .catch((error: unknown) => {
        console.error(error);
        if (!cancelled) setLoad({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /** 設定を変える。すぐに画面に出し、保存に失敗したら元に戻す */
  const handleChange = async (
    patch: Partial<Pick<ExtensionSettings, "unusedTabDays" | "groupSimilarTabs" | "viewMinutes">>,
  ) => {
    if (load.status !== "ready") return;
    const previous = load.settings;
    setLoad({ status: "ready", settings: { ...previous, ...patch } });
    setSave({ status: "saving" });
    try {
      const settings = await updateExtensionSettings(patch);
      setLoad({ status: "ready", settings });
      setSave({ status: "saved" });
    } catch (error) {
      console.error(error);
      setLoad({ status: "ready", settings: previous });
      setSave({ status: "error", message: "保存できませんでした。もう一度お試しください。" });
    }
  };

  const ready = load.status === "ready";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="px-1 text-sm font-bold text-muted">整理のルール</h2>
        <p aria-live="polite" className="text-[13px] text-muted">
          {save.status === "saving"
            ? "保存しています…"
            : save.status === "saved"
              ? "保存しました"
              : ""}
        </p>
      </div>

      {load.status === "unavailable" ? (
        <p
          role="alert"
          className="rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-ink"
        >
          拡張機能が見つかりません。Protab の拡張機能を入れてから、このページを開き直してください。
        </p>
      ) : null}
      {load.status === "error" ? (
        <p
          role="alert"
          className="rounded-xl border border-danger-line bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          設定を読み込めませんでした。ページを開き直してください。
        </p>
      ) : null}
      {save.status === "error" ? (
        <p role="alert" className="px-1 text-[13px] text-danger">
          {save.message}
        </p>
      ) : null}

      <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
        <SettingRow
          icon={<CalendarClock size={18} aria-hidden="true" />}
          iconClassName="bg-warning-soft text-warning"
          title={
            <>
              <SelectBox
                label="見ていないタブとみなす日数"
                value={String(ready ? load.settings.unusedTabDays : 7)}
                disabled={!ready || save.status === "saving"}
                onChange={(value) => void handleChange({ unusedTabDays: Number(value) })}
                options={UNUSED_TAB_DAY_OPTIONS.map((days) => ({
                  value: String(days),
                  label: `${days}日`,
                }))}
              />
              以上見ていないタブを「見ていないタブ」に入れる
            </>
          }
          description={
            load.status === "loading"
              ? "設定を読み込んでいます…"
              : "「タブの整理」と、ポップアップの「未使用を削除」に出てきます。"
          }
        />
        <SettingRow
          icon={<Timer size={18} aria-hidden="true" />}
          iconClassName="bg-doc-soft text-doc"
          title={
            <>
              タブを
              <SelectBox
                label="「見た」とみなす表示時間"
                value={String(ready ? load.settings.viewMinutes : DEFAULT_VIEW_MINUTES)}
                disabled={!ready || save.status === "saving"}
                onChange={(value) => void handleChange({ viewMinutes: Number(value) })}
                options={VIEW_MINUTE_OPTIONS.map((minutes) => ({
                  value: String(minutes),
                  label: minutes === 0 ? "0分（すぐ）" : `${minutes}分`,
                }))}
              />
              以上表示したら「見た」とみなす
            </>
          }
          description="画面に出ていた時間だけを数えます。裏で開いているだけの時間や、タブを切り替えるときに通り過ぎただけの表示は数えません。Chromeを終了すると、数えた時間はリセットされます。"
        />
        <SettingRow
          icon={<Layers size={18} aria-hidden="true" />}
          iconClassName="bg-brand-soft text-brand"
          title="似たタブを並べるとき、同じサイトをグループにまとめる"
          description="ポップアップの「整理する」と「タブの整理」の「似たタブを並べる」で使います。オフにすると、グループは作らずに並べ替えだけをします。"
          control={
            <Switch
              label="同じサイトをグループにまとめる"
              checked={ready && load.settings.groupSimilarTabs}
              disabled={!ready || save.status === "saving"}
              onChange={(checked) => void handleChange({ groupSimilarTabs: checked })}
            />
          }
        />
      </ul>
    </div>
  );
}

type SettingRowProps = {
  icon: ReactNode;
  iconClassName: string;
  title: ReactNode;
  description: string;
  control?: ReactNode;
  /** 機能がまだ無い設定。押せない形で「準備中」と出す */
  comingSoon?: boolean;
};

function SettingRow({
  icon,
  iconClassName,
  title,
  description,
  control,
  comingSoon,
}: SettingRowProps) {
  return (
    <li className="flex items-center gap-4 px-5 py-4">
      <span
        className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${iconClassName} ${comingSoon ? "opacity-60" : ""}`}
      >
        {icon}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p
          className={`flex flex-wrap items-center gap-2 text-[15px] font-bold ${comingSoon ? "text-muted" : "text-ink"}`}
        >
          {title}
          {comingSoon ? (
            <span className="rounded-full bg-canvas px-2 py-0.5 text-[11px] font-bold text-muted ring-1 ring-line">
              準備中
            </span>
          ) : null}
        </p>
        <p className="text-[13px] text-muted">{description}</p>
      </div>
      {control}
    </li>
  );
}

type SelectBoxProps = {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  disabled?: boolean;
  onChange?: (value: string) => void;
};

function SelectBox({ label, value, options, disabled, onChange }: SelectBoxProps) {
  return (
    <span className="relative inline-flex">
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange?.(event.target.value)}
        className="h-10 appearance-none rounded-lg border border-line bg-white pr-8 pl-3 text-base font-bold text-ink outline-none focus:border-brand disabled:cursor-not-allowed disabled:bg-canvas disabled:text-muted"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        size={16}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-muted"
      />
    </span>
  );
}

type SwitchProps = {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
};

/** オン・オフのスイッチ */
function Switch({ label, checked, disabled, onChange }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${checked ? "justify-end bg-brand" : "justify-start bg-line"}`}
    >
      <span className="size-5 rounded-full bg-white shadow-sm" />
    </button>
  );
}
