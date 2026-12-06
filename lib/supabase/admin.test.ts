import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { scopedToUser } from "./admin";

/** Cliente falso que anota cada llamada encadenada. */
function fakeAdmin() {
  const calls: Array<[string, ...unknown[]]> = [];
  const chain = (): unknown =>
    new Proxy(
      {},
      {
        get: (_target, method: string) => (...args: unknown[]) => {
          calls.push([method, ...args]);
          return chain();
        },
      },
    );
  const admin = {
    from(table: string) {
      calls.push(["from", table]);
      return chain();
    },
  };
  return { admin: admin as never, calls };
}

const USER = "11111111-1111-4111-8111-111111111111";

describe("cliente del cron acotado a un usuario", () => {
  it("toda lectura se filtra por user_id", () => {
    const { admin, calls } = fakeAdmin();
    const supabase = scopedToUser(admin, USER);
    supabase.from("transactions").select("id, amount_cents").gte("date", "2026-12-01");
    expect(calls).toEqual([
      ["from", "transactions"],
      ["select", "id, amount_cents"],
      ["eq", "user_id", USER],
      ["gte", "date", "2026-12-01"],
    ]);
  });

  it("las filas nuevas se guardan con ese user_id (aunque traigan otro)", () => {
    const { admin, calls } = fakeAdmin();
    const supabase = scopedToUser(admin, USER);
    supabase.from("notification_log").insert({ key: "k", user_id: "otro" } as never);
    supabase.from("bill_occurrences").upsert([{ bill_id: "b" }] as never, { onConflict: "bill_id,period" });
    expect(calls).toContainEqual(["insert", { key: "k", user_id: USER }, undefined]);
    expect(calls).toContainEqual(["upsert", [{ bill_id: "b", user_id: USER }], { onConflict: "bill_id,period" }]);
  });

  it("modificar y borrar también quedan acotados", () => {
    const { admin, calls } = fakeAdmin();
    const supabase = scopedToUser(admin, USER);
    supabase.from("push_subscriptions").delete().eq("endpoint", "https://x");
    supabase.from("user_settings").update({ onboarding_completed_at: null });
    expect(calls.filter(([method]) => method === "eq")).toEqual([
      ["eq", "user_id", USER],
      ["eq", "endpoint", "https://x"],
      ["eq", "user_id", USER],
    ]);
  });

  it("no permite llamar funciones RPC", () => {
    const { admin } = fakeAdmin();
    const supabase = scopedToUser(admin, USER);
    expect(() => supabase.rpc("bootstrap_user")).toThrow();
  });
});
