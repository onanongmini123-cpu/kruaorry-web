import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TeachingLevelPicker } from "./TeachingLevelPicker";

const render = (value: string[]) =>
  renderToStaticMarkup(React.createElement(TeachingLevelPicker, { value, onChange: () => {} }));

describe("TeachingLevelPicker", () => {
  it("starts with every group closed when nothing is chosen", () => {
    const html = render([]);
    expect(html.match(/aria-expanded="false"/g)).toHaveLength(6);
    expect(html).not.toContain('aria-expanded="true"');
    for (const label of ["ปฐมวัย", "ประถม", "มัธยมต้น", "มัธยมปลาย", "อาชีวะ", "อื่น ๆ"]) expect(html).toContain(label);
    expect(html).not.toContain("อนุบาล (เดิม)");
  });

  it("opens a group that has choices and marks them", () => {
    const html = render(["ป.3", "ป.4"]);
    expect(html.match(/aria-expanded="true"/g)).toHaveLength(1);
    expect(html).toContain("ป.3, ป.4");
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(2);
    expect(html).toContain("เลือกทั้งหมด");
  });

  it("shows the old อนุบาล as its own chip in ปฐมวัย", () => {
    const html = render(["อนุบาล"]);
    expect(html).toContain("อนุบาล (เดิม)");
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
  });
});
