import { describe, expect, it } from "vitest";
import {
  authCompletionDestination,
  ENGLISH_MEMBER_HOME,
  englishAuthDestination,
  FREE_SIGNUP_HREF,
  loginLanguageHref,
  MEMBER_HOME,
  safeAuthNext,
  safeUpgradeReturnPath,
  safeMembershipReturn,
  SIGNUP_DESTINATION,
} from "../authReturnPath";

const id = "123e4567-e89b-42d3-a456-426614174000";

describe("safeAuthNext", () => {
  it("accepts the known app and resource destinations", () => {
    expect(safeAuthNext("/app")).toBe("/app");
    expect(safeAuthNext("/app/live")).toBe("/app/live");
    expect(safeAuthNext("/app/live?x=1")).toBe(MEMBER_HOME);
    expect(safeAuthNext("/app/live?template=word-types-p3")).toBe("/app/live?template=word-types-p3");
    expect(safeAuthNext("/app/live?template=../x")).toBe(MEMBER_HOME);
    expect(safeAuthNext("/app/live?template=a&x=1")).toBe(MEMBER_HOME);
    expect(safeAuthNext("/app/live?template=a&template=b")).toBe(MEMBER_HOME);
    expect(safeAuthNext("/app/live?copy=0123456789ab")).toBe("/app/live?copy=0123456789ab");
    expect(safeAuthNext("/app/live?copy=0123456789AB")).toBe(MEMBER_HOME);
    expect(safeAuthNext("/app/live?copy=short")).toBe(MEMBER_HOME);
    expect(safeAuthNext("/app/live?copy=0123456789ab&template=x")).toBe(MEMBER_HOME);
    expect(safeAuthNext("/games/0123456789ab")).toBe("/games/0123456789ab");
    expect(safeAuthNext("/games/0123456789ab?x=1")).toBe(MEMBER_HOME);
    expect(safeAuthNext("/games/0123456789AB")).toBe(MEMBER_HOME);
    expect(safeAuthNext("/games/0123456789ab/print")).toBe(MEMBER_HOME);
    expect(safeUpgradeReturnPath("/games/0123456789ab")).toBe("/games/0123456789ab");
    expect(safeAuthNext("/app/other")).toBe(MEMBER_HOME);
    expect(safeAuthNext(`/app?resource=${id}`)).toBe(`/app?resource=${id}`);
    expect(safeAuthNext(`/resources/${id}`)).toBe(`/resources/${id}`);
    expect(safeAuthNext(`/download/${id}`)).toBe(`/download/${id}`);
    expect(safeAuthNext(`/download/${id}?name=${encodeURIComponent("ใบงานภาษาไทย.pdf")}&autoclose=1`))
      .toBe(`/download/${id}?name=${encodeURIComponent("ใบงานภาษาไทย.pdf")}&autoclose=1`);
    expect(safeAuthNext("/app?view=favorites")).toBe("/app?view=favorites");
    // The back office is a valid sign-in destination (it checks the role itself).
    expect(safeAuthNext("/admin")).toBe("/admin");
    expect(safeAuthNext("/admin?view=members")).toBe("/admin?view=members");
    expect(safeAuthNext("/admin?view=resources-featured")).toBe("/admin?view=resources-featured");
    expect(safeAuthNext("/membership")).toBe("/membership");
    expect(safeAuthNext("/membership?plan=founder")).toBe("/membership?plan=founder");
    expect(safeAuthNext("/membership?plan=teacher")).toBe("/membership?plan=teacher");
    expect(safeAuthNext(`/membership?plan=teacher&returnTo=${encodeURIComponent(`/resources/${id}`)}`))
      .toBe(`/membership?plan=teacher&returnTo=${encodeURIComponent(`/resources/${id}`)}`);
    expect(safeAuthNext("/app?view=library&q=%E0%B8%A0%E0%B8%B2%E0%B8%A9%E0%B8%B2%E0%B9%84%E0%B8%97%E0%B8%A2&category=%E0%B9%83%E0%B8%9A%E0%B8%87%E0%B8%B2%E0%B8%99&grade=p2"))
      .toBe("/app?view=library&q=%E0%B8%A0%E0%B8%B2%E0%B8%A9%E0%B8%B2%E0%B9%84%E0%B8%97%E0%B8%A2&category=%E0%B9%83%E0%B8%9A%E0%B8%87%E0%B8%B2%E0%B8%99&grade=p2");
  });

  it.each([
    null,
    "",
    "https://evil.example/app",
    "//evil.example/path",
    "/\\evil.example/path",
    "/auth/callback",
    "/administrator",
    "/admin/",
    "/admin/users",
    "/admin?view=Dash",
    "/admin?view=a&view=b",
    "/admin?view=a&next=https%3A%2F%2Fevil.example",
    "/admin?next=/app",
    "/admin#x",
    "/admin?view=" + "a".repeat(60),
    "/admin?view=../app",
    "//admin",
    "/%2Fadmin",
    "/resources/Not_A_Slug",
    "/resources/ab",
    "/resources/..%2Fadmin",
    "/resources/sentence-train/extra",
    "/resources/sentence-train?next=/admin",
    `/resources/${id}?redirect=https%3A%2F%2Fevil.example`,
    "/download/not-a-uuid",
    `/download/${id}?autoclose=0`,
    `/download/${id}?name=a%2Fb.pdf`,
    `/download/${id}?name=a&name=b`,
    `/app?resource=${id}&redirect=https%3A%2F%2Fevil.example`,
    `/app?resource=bad`,
    "/app?view=admin",
    "/app?view=favorites&view=library",
    "/app?view=library&grade=p2&grade=p3",
    "/app?view=library&grade=%E0%B8%9B.2",
    "/app?view=library&unknown=value",
    "/app#fragment",
    "/membership?redirect=https%3A%2F%2Fevil.example",
    "/membership?plan=free",
    "/membership?plan=founder&plan=teacher",
    `/membership?plan=teacher&returnTo=${encodeURIComponent("https://evil.example")}`,
    `/membership?plan=teacher&returnTo=${encodeURIComponent("//evil.example/path")}`,
    `/membership?plan=teacher&returnTo=${encodeURIComponent(`/resources/${id}`)}&returnTo=%2Fapp`,
    "/membership?plan=teacher&redirect=https%3A%2F%2Fevil.example",
    "/membership#how-to-pay",
  ])("falls back to /app for an unsafe destination: %s", (raw) => {
    expect(safeAuthNext(raw)).toBe("/");
  });
});

describe("authCompletionDestination", () => {
  it("signup completion is /app, except for the membership page the visitor chose a plan on", () => {
    expect(FREE_SIGNUP_HREF).toBe("/login?mode=signup&next=%2Fapp");
    expect(SIGNUP_DESTINATION).toBe("/");
    expect(authCompletionDestination("signup", "/app")).toBe("/");
    expect(authCompletionDestination("signup", `/app?resource=${id}`)).toBe("/");
    expect(authCompletionDestination("signup", "https://evil.example/steal")).toBe("/");
    expect(authCompletionDestination("signup", `/download/${id}?name=a.pdf`)).toBe("/");
    expect(authCompletionDestination("signup", "/membership?plan=teacher&returnTo=%2Fapp")).toBe("/membership?plan=teacher&returnTo=%2Fapp");
    expect(authCompletionDestination("signup", "/membership?plan=founder")).toBe("/membership?plan=founder");
    expect(authCompletionDestination("signup", "/membership")).toBe("/membership");
  });

  it("safeMembershipReturn allows only /membership with a plan and a safe returnTo", () => {
    expect(safeMembershipReturn("/membership?plan=teacher&returnTo=%2Fapp")).toBe("/membership?plan=teacher&returnTo=%2Fapp");
    expect(safeMembershipReturn(`/membership?plan=founder&returnTo=${encodeURIComponent(`/resources/${id}`)}`)).toContain("/membership?plan=founder");
    for (const bad of [
      null, undefined, "", "/app", "/membership/", "/membership/extra", "/membershipx", "/membership?plan=admin",
      "/membership?plan=teacher&x=1", "/membership?plan=teacher&plan=founder", "/membership?plan=teacher&returnTo=https%3A%2F%2Fevil.example",
      "/membership?plan=teacher&returnTo=%2F%2Fevil.example", "/membership?plan=teacher&returnTo=%2Fadmin",
      "//evil.example/membership", "https://evil.example/membership", "/\\evil.example", "/membership\n?plan=teacher",
      "/membership#frag", "/membership?plan=teacher#x", "javascript:alert(1)", `/${"a".repeat(800)}`,
    ]) {
      expect(safeMembershipReturn(bad as string | null | undefined), String(bad)).toBeNull();
    }
  });

  it("sign-in keeps its wider allowlist and still sends a bad membership path to /app", () => {
    expect(authCompletionDestination("signin", "/membership?plan=teacher&returnTo=%2Fapp")).toBe("/membership?plan=teacher&returnTo=%2Fapp");
    expect(authCompletionDestination("signin", "/membership?plan=evil")).toBe("/");
    expect(authCompletionDestination("signin", "/membership?plan=teacher&x=1")).toBe("/");
  });

  it("preserves only an allowlisted next for sign-in", () => {
    expect(authCompletionDestination("signin", `/resources/${id}`)).toBe(`/resources/${id}`);
    expect(authCompletionDestination("signin", `/membership?plan=teacher&returnTo=${encodeURIComponent(`/resources/${id}`)}`))
      .toBe(`/membership?plan=teacher&returnTo=${encodeURIComponent(`/resources/${id}`)}`);
    expect(authCompletionDestination("signin", "//evil.example/steal")).toBe("/");
  });
});

describe("safeUpgradeReturnPath", () => {
  it("accepts only app state and a UUID public-resource detail", () => {
    expect(safeUpgradeReturnPath(`/resources/${id}`)).toBe(`/resources/${id}`);
    expect(safeUpgradeReturnPath(`/app?resource=${id}`)).toBe(`/app?resource=${id}`);
  });

  it.each([
    "https://evil.example/resource",
    "//evil.example/resource",
    "/\\evil.example/resource",
    "/membership?plan=teacher",
    `/download/${id}`,
    `/resources/${id}#payment`,
    `/resources/${id}?next=%2F%2Fevil.example`,
  ])("falls back for an unsafe upgrade return path: %s", (raw) => {
    expect(safeUpgradeReturnPath(raw)).toBe("/app");
  });

  it("keeps a signed-in visitor on a slug address after login or upgrade", () => {
    expect(safeAuthNext("/resources/sentence-train")).toBe("/resources/sentence-train");
    expect(authCompletionDestination("signin", "/resources/grammar-boss-battle")).toBe("/resources/grammar-boss-battle");
    expect(safeUpgradeReturnPath("/resources/sentence-train")).toBe("/resources/sentence-train");
  });
});

describe("the back office is never a sign-up destination", () => {
  it("sign-up always ends at /app or the membership page, whatever next says", () => {
    expect(authCompletionDestination("signup", "/admin")).toBe("/");
    expect(authCompletionDestination("signup", "/admin?view=members")).toBe("/");
    expect(authCompletionDestination("signin", "/admin")).toBe("/admin");
  });

  it("a plain sign-in lands on the shared homepage; the member area stays reachable on request", () => {
    expect(MEMBER_HOME).toBe("/");
    expect(authCompletionDestination("signin", null)).toBe("/");
    expect(authCompletionDestination("signin", "/")).toBe("/");
    expect(authCompletionDestination("signin", "/?x=1")).toBe("/");
    expect(authCompletionDestination("signin", "/app")).toBe("/app");
    expect(authCompletionDestination("signin", "/app?view=library")).toBe("/app?view=library");
  });
});

describe("English sign-in page destinations (/en/login)", () => {
  it("allows the English copy of a library set page, and nothing around it", () => {
    expect(safeAuthNext("/en/games/0123456789ab")).toBe("/en/games/0123456789ab");
    expect(safeAuthNext("/en/games/0123456789ab?x=1")).toBe(MEMBER_HOME);
    expect(safeAuthNext("/en/games/0123456789ab/print")).toBe(MEMBER_HOME);
    expect(safeAuthNext("/fr/games/0123456789ab")).toBe(MEMBER_HOME);
    expect(safeAuthNext("//en/games/0123456789ab")).toBe(MEMBER_HOME);
  });

  it("starts English members in My account (/en/app), and resumes only allowlisted pages", () => {
    expect(ENGLISH_MEMBER_HOME).toBe("/en/app");
    expect(englishAuthDestination("signup", "/en/games/0123456789ab")).toBe("/en/app");
    // Sign-up from the membership wizard comes back to it in English too (the same wizard, 6 ธ.ค.).
    expect(englishAuthDestination("signup", "/membership?plan=teacher")).toBe("/membership?plan=teacher");
    expect(englishAuthDestination("signup", "/membership?plan=teacher&returnTo=https%3A%2F%2Fevil.example")).toBe("/en/app");
    expect(englishAuthDestination("signin", null)).toBe("/en/app");
    expect(englishAuthDestination("signin", "/")).toBe("/en/app");
    expect(englishAuthDestination("signin", "https://evil.example")).toBe("/en/app");
    expect(englishAuthDestination("signin", "/en/games/0123456789ab")).toBe("/en/games/0123456789ab");
    expect(englishAuthDestination("signin", "/app/live?copy=0123456789ab")).toBe("/app/live?copy=0123456789ab");
    expect(englishAuthDestination("signin", "/admin")).toBe("/admin");
    expect(englishAuthDestination("signin", "/en/membership")).toBe("/en/membership");
  });

  it("returns to the English member pages only without parameters", () => {
    expect(safeAuthNext("/en/app")).toBe("/en/app");
    expect(safeAuthNext("/en/membership")).toBe("/en/membership");
    expect(safeAuthNext("/en/app?x=1")).toBe(MEMBER_HOME);
    expect(safeAuthNext("/en/membership?plan=teacher")).toBe(MEMBER_HOME);
    expect(safeAuthNext("/en/app/other")).toBe(MEMBER_HOME);
    expect(safeAuthNext("/en/membership#x")).toBe(MEMBER_HOME);
    // Sign-up still never carries anything but the Thai membership page.
    expect(authCompletionDestination("signup", "/en/app")).toBe(SIGNUP_DESTINATION);
  });
});

describe("the whiteboard (/whiteboard) as a destination", () => {
  it("brings sign-in and sign-up back to the board, in both languages", () => {
    expect(safeAuthNext("/whiteboard")).toBe("/whiteboard");
    expect(safeAuthNext("/en/whiteboard")).toBe("/en/whiteboard");
    expect(authCompletionDestination("signup", "/whiteboard")).toBe("/whiteboard");
    expect(englishAuthDestination("signup", "/en/whiteboard")).toBe("/en/whiteboard");
    expect(englishAuthDestination("signin", "/en/whiteboard")).toBe("/en/whiteboard");
  });

  it("accepts no parameters or longer paths", () => {
    expect(safeAuthNext("/whiteboard?x=1")).toBe(MEMBER_HOME);
    expect(safeAuthNext("/whiteboard/anything")).toBe(MEMBER_HOME);
    expect(authCompletionDestination("signup", "/whiteboard?wbdemo=1")).toBe(SIGNUP_DESTINATION);
  });

  it("keeps the board when the sign-in page changes language", () => {
    expect(loginLanguageHref("en", "signup", "/whiteboard")).toBe("/en/login?mode=signup&next=%2Fen%2Fwhiteboard");
    expect(loginLanguageHref("th", "signin", "/en/whiteboard")).toBe("/login?next=%2Fwhiteboard");
  });
});
