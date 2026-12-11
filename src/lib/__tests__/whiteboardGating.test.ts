import { describe, expect, it } from "vitest";
import { FREE_PAGE_LIMIT, FREE_TEMPLATES, WHITEBOARD_GATING, canAddPage, isWhiteboardPro, whiteboardDemoAllowed, whiteboardLimits } from "../whiteboard/gating";
import { TEMPLATE_TABS } from "../whiteboard/templates";

describe("whiteboard gating", () => {
  it("is off in รอบ 1", () => {
    expect(WHITEBOARD_GATING).toBe(false);
  });

  it("with gating off, a free member gets everything", () => {
    const limits = whiteboardLimits(false, false);
    expect(limits.maxPages).toBeNull();
    expect(canAddPage(500, limits)).toBe(true);
    for (const [tab, defs] of TEMPLATE_TABS.entries()) for (const def of defs) expect(limits.canUseTemplate(tab, def.id)).toBe(true);
  });

  it("with gating on, a free member gets 3 pages, 4 templates per tab, and the logo", () => {
    const limits = whiteboardLimits(true, false);
    expect(limits.maxPages).toBe(FREE_PAGE_LIMIT);
    expect(canAddPage(2, limits)).toBe(true);
    expect(canAddPage(3, limits)).toBe(false);
    expect(limits.exportLogo).toBe(true);
    for (const [tab, defs] of TEMPLATE_TABS.entries()) {
      const open = defs.filter((def) => limits.canUseTemplate(tab, def.id));
      expect(open.length, `tab ${tab}`).toBe(4);
    }
  });

  it("with gating on, Teacher Pro gets everything and no logo", () => {
    const limits = whiteboardLimits(true, true);
    expect(limits.maxPages).toBeNull();
    expect(limits.exportLogo).toBe(false);
    expect(limits.canUseTemplate(0, "mul")).toBe(true);
  });

  it("names only templates that exist in their tab", () => {
    FREE_TEMPLATES.forEach((ids, tab) => {
      for (const id of ids) expect(TEMPLATE_TABS[tab].some((def) => def.id === id), id).toBe(true);
    });
  });

  it("counts Teacher and Founder as Pro", () => {
    expect(isWhiteboardPro("teacher")).toBe(true);
    expect(isWhiteboardPro("founder")).toBe(true);
    expect(isWhiteboardPro("free")).toBe(false);
    expect(isWhiteboardPro(undefined)).toBe(false);
  });
});

describe("the ?wbdemo=1 test mode", () => {
  it("works on a Preview or local build", () => {
    expect(whiteboardDemoAllowed("?wbdemo=1", "kruaorry-web-git-feat-whiteboard-kru-onry.vercel.app", "1")).toBe(true);
    expect(whiteboardDemoAllowed("?wbdemo=1", "localhost", "1")).toBe(true);
  });

  it("never works on a production build or on kruaorry.com", () => {
    expect(whiteboardDemoAllowed("?wbdemo=1", "kruaorry-web.vercel.app", "0")).toBe(false);
    expect(whiteboardDemoAllowed("?wbdemo=1", "kruaorry.com", "1")).toBe(false);
    expect(whiteboardDemoAllowed("?wbdemo=1", "www.kruaorry.com", "1")).toBe(false);
    expect(whiteboardDemoAllowed("?wbdemo=1", "localhost", undefined)).toBe(false);
  });

  it("needs the exact parameter", () => {
    expect(whiteboardDemoAllowed("", "localhost", "1")).toBe(false);
    expect(whiteboardDemoAllowed("?wbdemo=true", "localhost", "1")).toBe(false);
  });
});
