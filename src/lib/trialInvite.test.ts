import { describe, expect, it } from "vitest";
import { trialInviteAudience, trialInviteHref } from "./trialInvite";

describe("trial invitation", () => {
  it("offers a trial only to guests and eligible members", () => {
    expect(trialInviteAudience("guest", null)).toBe("guest");
    expect(trialInviteAudience("member", "eligible")).toBe("eligible");
    expect(trialInviteAudience("member", "unconfirmed")).toBe("unconfirmed");
    for (const status of ["used", "member", "signed_out", null] as const) {
      expect(trialInviteAudience("member", status)).toBe("hidden");
    }
    expect(trialInviteAudience("checking", null)).toBe("hidden");
  });

  it("takes guests through sign-up and members to the existing Teacher Pro wizard", () => {
    for (const lang of ["th", "en"] as const) {
      const prefix = lang === "en" ? "/en" : "";
      const guest = trialInviteHref("guest", lang);
      const target = new URL(guest!, "https://kruaorry.com");
      expect(target.pathname).toBe(`${prefix}/login`);
      expect(target.searchParams.get("mode")).toBe("signup");
      expect(target.searchParams.get("next")).toBe("/membership?plan=teacher");
      expect(trialInviteHref("eligible", lang)).toBe(`${prefix}/membership?plan=teacher`);
      expect(trialInviteHref("hidden", lang)).toBeNull();
    }
  });
});
