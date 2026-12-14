import { describe, expect, it } from "vitest";
import { signSession, verifySession } from "./session-token";

const SECRET = "x".repeat(32);

describe("session token", () => {
  it("accepte un jeton signé", () => {
    expect(verifySession(signSession("user_1", SECRET), SECRET)).toBe("user_1");
  });
  it("refuse un jeton altéré", () => {
    const t = signSession("user_1", SECRET).replace("user_1", "user_2");
    expect(verifySession(t, SECRET)).toBeNull();
  });
  it("refuse un autre secret", () => {
    expect(verifySession(signSession("user_1", SECRET), "y".repeat(32))).toBeNull();
  });
  it("refuse l'absence ou un format invalide", () => {
    expect(verifySession(undefined, SECRET)).toBeNull();
    expect(verifySession("nodot", SECRET)).toBeNull();
    expect(verifySession(".abc", SECRET)).toBeNull();
  });
});
