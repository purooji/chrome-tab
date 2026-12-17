import { describe, expect, it } from "vitest";
import { resolveSession, SESSION_GAP_MS } from "../utils/usage-log/session";

const ids = () => {
  let n = 0;
  return () => `s${++n}`;
};

describe("resolveSession", () => {
  it("初めてのウィンドウでは新しいセッションを作る", () => {
    const { sessionId, state } = resolveSession({}, 1, 1000, ids());
    expect(sessionId).toBe("s1");
    expect(state).toEqual({ "1": { sessionId: "s1", lastOpenedAt: 1000 } });
  });

  it("直前のタブから5分以内なら同じセッションを続け、最終時刻を更新する", () => {
    const start = { "1": { sessionId: "s1", lastOpenedAt: 0 } };
    const { sessionId, state } = resolveSession(start, 1, SESSION_GAP_MS, ids());
    expect(sessionId).toBe("s1");
    expect(state["1"]?.lastOpenedAt).toBe(SESSION_GAP_MS);
  });

  it("5分を超えたら新しいセッションにする", () => {
    const start = { "1": { sessionId: "old", lastOpenedAt: 0 } };
    expect(resolveSession(start, 1, SESSION_GAP_MS + 1, ids()).sessionId).toBe("s1");
  });

  it("別のウィンドウは時間が近くても別のセッションにする", () => {
    const start = { "1": { sessionId: "w1", lastOpenedAt: 0 } };
    const { sessionId, state } = resolveSession(start, 2, 10, ids());
    expect(sessionId).toBe("s1");
    expect(state["1"]?.sessionId).toBe("w1");
  });

  it("期限切れの他ウィンドウの状態は捨てる", () => {
    const start = { "1": { sessionId: "w1", lastOpenedAt: 0 } };
    const { state } = resolveSession(start, 2, SESSION_GAP_MS + 1, ids());
    expect(Object.keys(state)).toEqual(["2"]);
  });

  it("時計が巻き戻ったら新しいセッションにする", () => {
    const start = { "1": { sessionId: "w1", lastOpenedAt: 1000 } };
    expect(resolveSession(start, 1, 500, ids()).sessionId).toBe("s1");
  });
});
