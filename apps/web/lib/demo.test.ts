import { describe, expect, it } from "vitest";
import { assertNotDemo, DEMO_READ_ONLY_MESSAGE, isDemoUser } from "./demo";

describe("isDemoUser", () => {
  it("detects app_metadata role demo", () => {
    expect(isDemoUser({ app_metadata: { role: "demo" } })).toBe(true);
  });

  it("treats normal and missing users as not demo", () => {
    expect(isDemoUser({ app_metadata: { role: "authenticated" } })).toBe(false);
    expect(isDemoUser({ app_metadata: {} })).toBe(false);
    expect(isDemoUser({})).toBe(false);
    expect(isDemoUser(null)).toBe(false);
    expect(isDemoUser(undefined)).toBe(false);
  });

  it("ignores user_metadata-style roles (only app_metadata counts)", () => {
    // A user can edit their own user_metadata, so a role there must never
    // grant or remove demo status.
    expect(
      isDemoUser({
        app_metadata: {},
        // @ts-expect-error deliberately wrong shape
        user_metadata: { role: "demo" },
      }),
    ).toBe(false);
  });
});

describe("assertNotDemo", () => {
  it("throws the read-only message for demo users", () => {
    expect(() => assertNotDemo({ app_metadata: { role: "demo" } })).toThrow(
      DEMO_READ_ONLY_MESSAGE,
    );
  });

  it("allows normal users", () => {
    expect(() => assertNotDemo({ app_metadata: {} })).not.toThrow();
  });
});
