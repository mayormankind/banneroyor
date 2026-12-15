import { describe, expect, it } from "vitest";
import { evaluateRecallClaim } from "./recall-usage";

describe("evaluateRecallClaim", () => {
  it("allows when the RPC claims usage", () => {
    expect(evaluateRecallClaim("ok", null, true)).toEqual({ allowed: true });
    expect(evaluateRecallClaim("ok", null, false)).toEqual({ allowed: true });
  });

  it("returns 429 with a friendly message at the per-user cap", () => {
    const out = evaluateRecallClaim("user_limit", null, true);
    expect(out.allowed).toBe(false);
    if (!out.allowed) {
      expect(out.status).toBe(429);
      expect(out.message).toMatch(/daily recall limit/i);
    }
  });

  it("returns 429 at the global cap", () => {
    const out = evaluateRecallClaim("global_limit", null, false);
    expect(out.allowed).toBe(false);
    if (!out.allowed) expect(out.status).toBe(429);
  });

  it("fails closed for demo when the RPC is missing (pre-migration)", () => {
    const out = evaluateRecallClaim(
      null,
      { message: "function claim_recall_usage does not exist" },
      true,
    );
    expect(out.allowed).toBe(false);
    if (!out.allowed) expect(out.status).toBe(503);
  });

  it("fails open for the owner when the RPC is missing (pre-migration)", () => {
    expect(
      evaluateRecallClaim(null, { message: "does not exist" }, false),
    ).toEqual({ allowed: true });
  });

  it("treats unexpected payloads like errors", () => {
    expect(evaluateRecallClaim("surprise", null, true).allowed).toBe(false);
    expect(evaluateRecallClaim("surprise", null, false).allowed).toBe(true);
  });
});
