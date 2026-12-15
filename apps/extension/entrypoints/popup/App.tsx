import { ArrowUpRight, Clock, Copy, Search, Sparkles, Square } from "lucide-react";

const actions = [
  { label: "整理する", detail: "似たタブをまとめる", icon: Sparkles },
  { label: "重複を削除", detail: "重複 3件", icon: Copy },
  { label: "未使用を削除", detail: "7日以上 5件", icon: Clock },
];

const presets: { label: string; count: number }[] = [];

export default function App() {
  return (
    <main className="popup">
      <label className="search-box">
        <Search size={17} aria-hidden="true" />
        <input
          type="search"
          aria-label="タイトル・URLで検索"
          placeholder="タイトル・URLで検索"
          disabled
        />
      </label>

      <div className="actions">
        {actions.map(({ label, detail, icon: Icon }) => (
          <button type="button" className="action" key={label} disabled>
            <span className="label">
              <Icon size={15} aria-hidden="true" />
              {label}
            </span>
            <span className="detail">{detail}</span>
          </button>
        ))}
      </div>

      <section aria-labelledby="presets-heading">
        <div className="section-heading">
          <h1 id="presets-heading">プリセット</h1>
          <button type="button" className="edit-button" disabled>
            追加・編集
          </button>
        </div>
        <div className="presets">
          {presets.map(({ label, count }) => (
            <button type="button" className="preset" key={label} disabled>
              <span className="label">
                <Square size={17} aria-hidden="true" />
                {label}
              </span>
              <span className="detail">{count} tabs</span>
            </button>
          ))}
        </div>
      </section>

      <button type="button" className="open-tabs" disabled>
        <ArrowUpRight size={18} aria-hidden="true" />
        <span>開いているタブを詳しく見る</span>
        <span className="tab-count">12件</span>
      </button>
    </main>
  );
}
