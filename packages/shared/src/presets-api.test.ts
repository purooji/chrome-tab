import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPreset, deletePreset, listPresets, updatePreset } from "./presets-api";

// ローカルSupabaseの固定デモ値（全環境共通、.env.exampleと同じ）
const URL = "http://127.0.0.1:54321";
const ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SERVICE_ROLE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const admin = createClient(URL, SERVICE_ROLE_KEY);

async function createTestUser(email: string): Promise<{ client: SupabaseClient; userId: string }> {
  const password = "test-password-123!";
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user) {
    throw error ?? new Error("テストユーザーの作成に失敗しました");
  }

  const client = createClient(URL, ANON_KEY);
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) {
    throw signInError;
  }

  return { client, userId: data.user.id };
}

describe("presetsのCRUD関数", () => {
  let userId: string;
  let client: SupabaseClient;

  beforeAll(async () => {
    try {
      await admin.auth.admin.listUsers({ perPage: 1 });
    } catch (error) {
      throw new Error(
        "ローカルSupabaseに接続できません。`supabase start`（または`make db-start`）を実行してから再度テストしてください。",
        { cause: error },
      );
    }

    const user = await createTestUser(`presets-api-test-${Date.now()}@example.com`);
    client = user.client;
    userId = user.userId;
  });

  afterAll(async () => {
    if (userId) await admin.auth.admin.deleteUser(userId);
  });

  it("名前が空だと拒否される", async () => {
    await expect(
      createPreset(client, { name: "", urls: ["https://example.com"] }),
    ).rejects.toThrow();
  });

  it("urlsが0件だと拒否される", async () => {
    await expect(createPreset(client, { name: "授業用", urls: [] })).rejects.toThrow();
  });

  it("urlsに不正な値が入っていると拒否される", async () => {
    await expect(createPreset(client, { name: "授業用", urls: ["not-a-url"] })).rejects.toThrow();
  });

  it("urlsにhttp/https以外のスキームが入っていると拒否される", async () => {
    await expect(
      createPreset(client, { name: "授業用", urls: ["javascript:alert(1)"] }),
    ).rejects.toThrow();
    await expect(
      createPreset(client, { name: "授業用", urls: ["data:text/html,<script>alert(1)</script>"] }),
    ).rejects.toThrow();
    await expect(
      createPreset(client, { name: "授業用", urls: ["chrome://settings"] }),
    ).rejects.toThrow();
  });

  it("作成・一覧取得・更新・削除がひと通りできる", async () => {
    const created = await createPreset(client, {
      name: "授業用",
      urls: ["https://example.com/a", "https://example.com/b"],
    });
    expect(created.name).toBe("授業用");
    expect(created.urls).toEqual(["https://example.com/a", "https://example.com/b"]);

    const listed = await listPresets(client);
    expect(listed.map((p) => p.id)).toContain(created.id);

    const updated = await updatePreset(client, created.id, {
      name: "授業用（更新）",
      urls: ["https://example.com/c"],
    });
    expect(updated.name).toBe("授業用（更新）");
    expect(updated.urls).toEqual(["https://example.com/c"]);

    await deletePreset(client, created.id);

    const afterDelete = await listPresets(client);
    expect(afterDelete.map((p) => p.id)).not.toContain(created.id);
  });

  it("存在しないidの更新・削除は拒否される", async () => {
    const missingId = "00000000-0000-0000-0000-000000000000";

    await expect(
      updatePreset(client, missingId, { name: "存在しない", urls: ["https://example.com"] }),
    ).rejects.toThrow();
    await expect(deletePreset(client, missingId)).rejects.toThrow();
  });
});
