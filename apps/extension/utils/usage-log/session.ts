// 「ひとまとまりに開かれたタブ群」の判定。
// 同じウィンドウで、直前にタブを開いてから SESSION_GAP_MS 以内なら同じセッションとみなす。

export const SESSION_GAP_MS = 5 * 60 * 1000;

export type WindowSession = { sessionId: string; lastOpenedAt: number };

/** windowId（文字列化）→ そのウィンドウの直近セッション。storage.session に保存する */
export type SessionState = Record<string, WindowSession>;

export function resolveSession(
  state: SessionState,
  windowId: number,
  now: number,
  createId: () => string,
  gapMs: number = SESSION_GAP_MS,
): { sessionId: string; state: SessionState } {
  const key = String(windowId);
  const current = state[key];
  const continues =
    current !== undefined && now >= current.lastOpenedAt && now - current.lastOpenedAt <= gapMs;
  const sessionId = continues ? current.sessionId : createId();

  // 期限切れのウィンドウは捨てて、保存する状態が増え続けないようにする
  const next: SessionState = {};
  for (const [otherKey, session] of Object.entries(state)) {
    if (otherKey !== key && now - session.lastOpenedAt <= gapMs) {
      next[otherKey] = session;
    }
  }
  next[key] = { sessionId, lastOpenedAt: now };

  return { sessionId, state: next };
}
