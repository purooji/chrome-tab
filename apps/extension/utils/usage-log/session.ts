// 「ひとまとまりに開かれたタブ群」の判定。
// 同じウィンドウで、直前にタブを開いてから SESSION_GAP_MS 以内なら同じセッションとみなす。
// ただし間隔を空けずにタブを開き続けると1日中が1セッションになってしまうため、
// セッション開始から SESSION_MAX_MS を過ぎたら区切る。
// 新しいタブを開いたときだけ呼ぶこと（同じタブ内のページ移動ではセッションを延ばさない）。

export const SESSION_GAP_MS = 5 * 60 * 1000;
export const SESSION_MAX_MS = 30 * 60 * 1000;

export type WindowSession = { sessionId: string; startedAt: number; lastOpenedAt: number };

/** windowId（文字列化）→ そのウィンドウの直近セッション。storage.session に保存する */
export type SessionState = Record<string, WindowSession>;

export function resolveSession(
  state: SessionState,
  windowId: number,
  now: number,
  createId: () => string,
): { sessionId: string; state: SessionState } {
  const key = String(windowId);
  const current = state[key];
  const continues =
    current !== undefined &&
    now >= current.lastOpenedAt &&
    now - current.lastOpenedAt <= SESSION_GAP_MS &&
    now - current.startedAt <= SESSION_MAX_MS;
  const session: WindowSession = continues
    ? { ...current, lastOpenedAt: now }
    : { sessionId: createId(), startedAt: now, lastOpenedAt: now };

  // 期限切れのウィンドウは捨てて、保存する状態が増え続けないようにする
  const next: SessionState = {};
  for (const [otherKey, other] of Object.entries(state)) {
    if (otherKey !== key && now - other.lastOpenedAt <= SESSION_GAP_MS) {
      next[otherKey] = other;
    }
  }
  next[key] = session;

  return { sessionId: session.sessionId, state: next };
}
