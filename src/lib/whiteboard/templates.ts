import type { LineId } from "./model";

/*
 * Board backgrounds and inserted templates, drawn as SVG markup for a box W × H (pixels). The
 * drawings follow bg() in docs/whiteboard/prototype-v4.7.html; the words inside a template follow
 * the board's language. No user text ever goes into this markup.
 */

export type TemplateTab = 0 | 1 | 2;

export interface TemplateDef {
  id: string;
  label: { th: string; en: string };
  /** width ÷ height when inserted */
  aspect: number;
}

const T = (id: string, th: string, en: string, aspect: number): TemplateDef => ({ id, label: { th, en }, aspect });

/** The three insert tabs (คณิต · วิทย์ · ภาษา) and their templates, in the prototype's order. */
export const TEMPLATE_TABS: readonly (readonly TemplateDef[])[] = [
  [
    T("place", "ตารางหลักเลข", "Place-value chart", 1.6),
    T("nl", "เส้นจำนวน", "Number line", 2.6),
    T("xy", "แกน X–Y", "X–Y axes", 1.3),
    T("h100", "ตาราง 1–100", "1–100 chart", 1),
    T("bar", "บาร์โมเดล", "Bar model", 1.8),
    T("frac", "เศษส่วน", "Fractions", 1.4),
    T("clock", "หน้าปัดนาฬิกา", "Clock face", 1),
    T("div", "ตั้งหารยาว", "Long division", 1.4),
    T("mul", "ตารางสูตรคูณ", "Times table", 1.2),
    T("box", "กล่องคำตอบ", "Answer boxes", 1.4),
    T("graph", "กระดาษกราฟ", "Graph paper", 1.4),
  ],
  [
    T("cycle", "วัฏจักร", "Cycle", 1.4),
    T("table", "บันทึกผลการทดลอง", "Results table", 1.6),
    T("bars", "กราฟแท่ง", "Bar graph", 1.5),
    T("line", "กราฟเส้น", "Line graph", 1.5),
    T("steps", "ขั้นตอนวิธีการทางวิทย์", "Scientific method", 2.2),
    T("venn", "แผนภาพเวนน์", "Venn diagram", 1.6),
    T("chain", "ห่วงโซ่อาหาร", "Food chain", 2.4),
    T("tree", "จำแนกประเภท", "Classify", 1.5),
    T("label", "วาดภาพ + บอกส่วนประกอบ", "Draw and label", 1.3),
    T("kwl", "KWL", "KWL", 1.6),
    T("obs", "สังเกต–บันทึก", "Observation log", 1.3),
    T("cmp", "เปรียบเทียบ 2 สิ่ง", "Compare two things", 1.6),
  ],
  [
    T("wbox", "กล่องคำศัพท์", "Vocabulary box", 2),
    T("th4b", "แถบเส้นหัดเขียนไทย", "Thai handwriting strip", 4),
    T("en4b", "แถบเส้นหัดเขียน English", "English handwriting strip", 4),
    T("kwl", "KWL", "KWL", 1.6),
    T("venn", "แผนภาพเวนน์", "Venn diagram", 1.6),
    T("cmp", "เปรียบเทียบ 2 สิ่ง", "Compare two things", 1.6),
  ],
];

export const TEMPLATE_IDS: ReadonlySet<string> = new Set(TEMPLATE_TABS.flat().map((def) => def.id));

export function templateDef(id: string): TemplateDef | undefined {
  for (const tab of TEMPLATE_TABS) {
    const found = tab.find((def) => def.id === id);
    if (found) return found;
  }
  return undefined;
}

const WORDS = {
  th: {
    vocab: "คำศัพท์ / Vocabulary",
    place: ["แสน", "หมื่น", "พัน", "ร้อย", "สิบ", "หน่วย"],
    problem: "โจทย์: ____________________________",
    cycle: "วัฏจักร ______________________",
    experiment: "การทดลอง: ______________________",
    tableHead: ["ครั้งที่", "สิ่งที่เปลี่ยน", "ผลที่สังเกตได้", "หมายเหตุ"],
    barGraph: "กราฟแท่ง: ________________",
    lineGraph: "กราฟเส้น: ________________",
    method: "ขั้นตอนวิธีการทางวิทยาศาสตร์",
    steps: ["สังเกต", "ตั้งคำถาม", "สมมติฐาน", "ทดลอง", "สรุปผล"],
    vennTitle: "เปรียบเทียบ: ______ กับ ______",
    vennMiddle: "สิ่งที่เหมือนกัน (ตรงกลาง)",
    chain: "ห่วงโซ่อาหาร",
    chainSteps: ["ผู้ผลิต", "ผู้บริโภคลำดับ 1", "ผู้บริโภคลำดับ 2", "ผู้บริโภคลำดับ 3"],
    classify: "จำแนกประเภท",
    parts: "ส่วนประกอบของ ______________",
    topic: "เรื่อง: ______________________",
    kwl: ["K รู้อะไรแล้ว", "W อยากรู้อะไร", "L ได้เรียนรู้อะไร"],
    observe: "บันทึกการสังเกต: ______________",
    date: "วันที่ ____",
    compare: "เปรียบเทียบ",
  },
  en: {
    vocab: "Vocabulary / คำศัพท์",
    place: ["HTh", "TTh", "Th", "H", "T", "O"],
    problem: "Problem: ____________________________",
    cycle: "Cycle: ______________________",
    experiment: "Experiment: ______________________",
    tableHead: ["Trial", "What changed", "What we saw", "Notes"],
    barGraph: "Bar graph: ________________",
    lineGraph: "Line graph: ________________",
    method: "The scientific method",
    steps: ["Observe", "Ask", "Predict", "Test", "Conclude"],
    vennTitle: "Compare: ______ and ______",
    vennMiddle: "Alike (in the middle)",
    chain: "Food chain",
    chainSteps: ["Producer", "Consumer 1", "Consumer 2", "Consumer 3"],
    classify: "Classify",
    parts: "Parts of ______________",
    topic: "Topic: ______________________",
    kwl: ["K What I know", "W What I want to know", "L What I learned"],
    observe: "Observation log: ______________",
    date: "Date ____",
    compare: "Compare",
  },
} as const;

const FONT = "font-family=\"Noto Sans Thai, Tahoma, sans-serif\"";
const n = (value: number): string => (Math.round(value * 100) / 100).toString();

/** SVG markup (inside an <svg viewBox="0 0 W H">) for a board background or an inserted template. */
export function drawTemplate(kind: LineId | string, W: number, H: number, lang: "th" | "en" = "th"): string {
  const w = WORDS[lang];
  const P = "#7c5cf0";
  const G = "#b9a8f5";
  const u = W / 100;
  let o = "";
  const L = (a: number, b: number, c: number, d: number, stroke: string, width = 1, dash?: string) =>
    `<line x1="${n(a)}" y1="${n(b)}" x2="${n(c)}" y2="${n(d)}" stroke="${stroke}" stroke-width="${n(width)}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
  const four = (top: number, g: number, mid: string, base: string) => {
    for (let y = top; y + g * 3 < H - u * 2; y += g * 4.6) {
      o += L(u * 3, y, W - u * 3, y, "#8cc7c7", u * 0.25)
        + L(u * 3, y + g, W - u * 3, y + g, mid, u * 0.25, `${n(u * 1.2)} ${n(u)}`)
        + L(u * 3, y + g * 2, W - u * 3, y + g * 2, base, u * 0.3)
        + L(u * 3, y + g * 3, W - u * 3, y + g * 3, "#8cc7c7", u * 0.25);
    }
  };
  const grid = (cell: number, color: string) => {
    if (cell <= 0) return;
    for (let x = 0; x <= W; x += cell) o += L(x, 0, x, H, color, u * 0.12);
    for (let y = 0; y <= H; y += cell) o += L(0, y, W, y, color, u * 0.12);
  };
  const tx = (x: number, y: number, text: string | number, size: number, color = P, anchor = "middle") =>
    `<text x="${n(x)}" y="${n(y)}" font-size="${n(size)}" fill="${color}" font-weight="700" text-anchor="${anchor}" ${FONT}>${text}</text>`;
  const title = (text: string) => tx(u * 3, u * 5.5, text, u * 2.6, P, "start");
  const box = (x: number, y: number, bw: number, bh: number, stroke = G, fill = "#faf9ff") =>
    `<rect x="${n(x)}" y="${n(y)}" width="${n(bw)}" height="${n(bh)}" rx="${n(u)}" fill="${fill}" stroke="${stroke}" stroke-width="${n(u * 0.3)}"/>`;

  switch (kind) {
    case "th4": four(u * 5, u * 4.2, "#f4a6c4", "#8cc7c7"); break;
    case "en4": four(u * 5, u * 4, "#9db7ff", "#e0312f"); break;
    case "grid": grid(u * 4, "#e3e7f2"); break;
    case "blank": break;
    case "dot":
      for (let x = u * 3; x < W; x += u * 3) for (let y = u * 3; y < H; y += u * 3) o += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(u * 0.22)}" fill="#9aa4c4"/>`;
      break;
    case "th4b": four(u * 2, H / 3.6, "#f4a6c4", "#8cc7c7"); break;
    case "en4b": four(u * 2, H / 3.6, "#9db7ff", "#e0312f"); break;
    case "wbox":
      o += box(0, 0, W, H, P, "#fff") + `<rect x="0" y="0" width="${n(W)}" height="${n(H * 0.22)}" rx="${n(u)}" fill="#efeafe"/>` + tx(W / 2, H * 0.15, w.vocab, H * 0.09) + L(W * 0.5, H * 0.22, W * 0.5, H, G, u * 0.3);
      for (let i = 1; i < 4; i += 1) o += L(0, H * 0.22 + (H * 0.78 * i) / 4, W, H * 0.22 + (H * 0.78 * i) / 4, G, u * 0.2);
      break;
    case "graph":
      grid(u * 2, "#e3e8f4");
      for (let x = 0; x <= W; x += u * 10) o += L(x, 0, x, H, "#c5cfe6", u * 0.2);
      for (let y = 0; y <= H; y += u * 10) o += L(0, y, W, y, "#c5cfe6", u * 0.2);
      break;
    case "place": {
      grid(u * 4, "#eceff6");
      const cw = u * 9;
      const x0 = (W - cw * 6) / 2;
      o += `<rect x="${n(x0)}" y="${n(u * 3)}" width="${n(cw * 6)}" height="${n(u * 5)}" fill="#efeafe"/>`;
      w.place.forEach((label, i) => { o += tx(x0 + cw * i + cw / 2, u * 6.6, label, u * 2.2) + L(x0 + cw * i, u * 3, x0 + cw * i, H - u * 3, G, u * 0.3); });
      o += L(x0 + cw * 6, u * 3, x0 + cw * 6, H - u * 3, G, u * 0.3);
      break;
    }
    case "nl":
      for (const yy of [H * 0.35, H * 0.72]) {
        const x0 = W * 0.06;
        const x1 = W * 0.94;
        o += L(x0, yy, x1, yy, "#1d1d1d", u * 0.35);
        for (let i = 0; i <= 20; i += 1) {
          const x = x0 + ((x1 - x0) * i) / 20;
          const tick = u * (i % 5 ? 1 : 1.8);
          o += L(x, yy - tick, x, yy + tick, "#1d1d1d", u * 0.25) + (yy < H / 2 ? tx(x, yy + u * 4.5, i, u * 1.8, "#1d1d1d") : "");
        }
      }
      break;
    case "xy":
      grid(u * 3, "#e3e8f4");
      o += L(W / 2, 0, W / 2, H, "#1d1d1d", u * 0.35) + L(0, H / 2, W, H / 2, "#1d1d1d", u * 0.35) + tx(W - u * 2, H / 2 - u, "X", u * 2.4, "#1d1d1d") + tx(W / 2 + u * 2, u * 3, "Y", u * 2.4, "#1d1d1d");
      break;
    case "h100": {
      const s = Math.min(W * 0.9, H * 0.9) / 10;
      const x0 = (W - s * 10) / 2;
      const y0 = (H - s * 10) / 2;
      for (let i = 0; i <= 10; i += 1) o += L(x0 + i * s, y0, x0 + i * s, y0 + s * 10, "#c9d3ea", u * 0.2) + L(x0, y0 + i * s, x0 + s * 10, y0 + i * s, "#c9d3ea", u * 0.2);
      for (let i = 0; i < 100; i += 1) o += tx(x0 + (i % 10) * s + s / 2, y0 + Math.floor(i / 10) * s + s * 0.65, i + 1, s * 0.38, "#8a83a6");
      break;
    }
    case "bar":
      o += title(w.problem) + box(W * 0.08, H * 0.28, W * 0.84, H * 0.16, P, "#fff") + L(W * 0.5, H * 0.28, W * 0.5, H * 0.44, P, u * 0.3) + box(W * 0.08, H * 0.56, W * 0.5, H * 0.16, P, "#fff") + tx(W * 0.5, H * 0.86, "?  =  ______", u * 3, "#e0312f");
      break;
    case "frac": {
      o += box(W * 0.06, H * 0.12, W * 0.88, H * 0.16, "#e0312f", "#fff");
      for (let i = 1; i < 4; i += 1) o += L(W * 0.06 + (W * 0.88 * i) / 4, H * 0.12, W * 0.06 + (W * 0.88 * i) / 4, H * 0.28, "#e0312f", u * 0.3);
      const r = Math.min(W, H) * 0.2;
      for (const [cx, cy, parts] of [[W * 0.28, H * 0.64, 3], [W * 0.72, H * 0.64, 8]] as const) {
        o += `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="#fff" stroke="#e0312f" stroke-width="${n(u * 0.3)}"/>`;
        for (let i = 0; i < parts; i += 1) {
          const a = (i * 2 * Math.PI) / parts - Math.PI / 2;
          o += L(cx, cy, cx + Math.cos(a) * r, cy + Math.sin(a) * r, "#e0312f", u * 0.25);
        }
      }
      break;
    }
    case "clock": {
      const r = Math.min(W, H) * 0.4;
      const cx = W / 2;
      const cy = H / 2;
      o += `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="#fff" stroke="#1d1d1d" stroke-width="${n(u * 0.5)}"/>`;
      for (let i = 0; i < 60; i += 1) {
        const a = (i * Math.PI) / 30;
        const q = i % 5 ? 0.95 : 0.88;
        o += L(cx + Math.cos(a) * r * q, cy + Math.sin(a) * r * q, cx + Math.cos(a) * r, cy + Math.sin(a) * r, "#1d1d1d", u * (i % 5 ? 0.15 : 0.4));
      }
      for (let i = 1; i <= 12; i += 1) {
        const a = (i * Math.PI) / 6 - Math.PI / 2;
        o += tx(cx + Math.cos(a) * r * 0.75, cy + Math.sin(a) * r * 0.75 + r * 0.06, i, r * 0.15, "#1d1d1d");
      }
      o += `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(u * 0.8)}" fill="#1d1d1d"/>`;
      break;
    }
    case "div":
      grid(u * 4, "#eceff6");
      o += L(W * 0.35, H * 0.2, W * 0.35, H * 0.55, "#1d1d1d", u * 0.5)
        + `<path d="M${n(W * 0.35)} ${n(H * 0.2)} q ${n(u * 2)} ${n(u * 2)} 0 ${n(u * 6)}" fill="none" stroke="#1d1d1d" stroke-width="${n(u * 0.5)}"/>`
        + L(W * 0.35, H * 0.2, W * 0.8, H * 0.2, "#1d1d1d", u * 0.5);
      break;
    case "mul": {
      const cells = 11;
      const cw = (W * 0.9) / cells;
      const ch = (H * 0.9) / cells;
      const x0 = W * 0.05;
      const y0 = H * 0.05;
      o += `<rect x="${n(x0)}" y="${n(y0)}" width="${n(cw * cells)}" height="${n(ch)}" fill="#efeafe"/><rect x="${n(x0)}" y="${n(y0)}" width="${n(cw)}" height="${n(ch * cells)}" fill="#efeafe"/>`;
      for (let i = 0; i <= cells; i += 1) o += L(x0 + i * cw, y0, x0 + i * cw, y0 + ch * cells, "#c9d3ea", u * 0.2) + L(x0, y0 + i * ch, x0 + cw * cells, y0 + i * ch, "#c9d3ea", u * 0.2);
      o += tx(x0 + cw / 2, y0 + ch * 0.7, "×", ch * 0.5);
      for (let i = 1; i < cells; i += 1) o += tx(x0 + cw * i + cw / 2, y0 + ch * 0.7, i, ch * 0.45) + tx(x0 + cw / 2, y0 + ch * i + ch * 0.7, i, ch * 0.45);
      break;
    }
    case "box":
      for (let i = 0; i < 3; i += 1) for (let j = 0; j < 2; j += 1) o += box(W * (0.04 + j * 0.48), H * (0.05 + i * 0.32), W * 0.44, H * 0.28, P, "#fff") + tx(W * (0.04 + j * 0.48) + u * 2.5, H * (0.05 + i * 0.32) + u * 3.5, i * 2 + j + 1, u * 2.2);
      break;
    case "cycle": {
      o += title(w.cycle);
      const cx = W / 2;
      const cy = H * 0.55;
      const R = Math.min(W * 0.3, H * 0.33);
      const bw = W * 0.16;
      const bh = H * 0.18;
      o += `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(R)}" fill="none" stroke="#e6e2f0" stroke-width="${n(u * 0.4)}" stroke-dasharray="${n(u)} ${n(u)}"/>`;
      ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).forEach(([dx, dy], i) => { o += box(cx + dx * R - bw / 2, cy + dy * R - bh / 2, bw, bh) + tx(cx + dx * R, cy + dy * R + bh * 0.42, i + 1, u * 1.6, "#888"); });
      o += `<defs><marker id="wb-ar" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8z" fill="${P}"/></marker></defs>`;
      for (const [a, b] of [[1, -1], [1, 1], [-1, 1], [-1, -1]] as const) {
        o += `<path d="M${n(cx + a * R * 0.35)} ${n(cy + b * R * 0.8)} Q ${n(cx + a * R * 0.85)} ${n(cy + b * R * 0.85)} ${n(cx + a * R * 0.8)} ${n(cy + b * R * 0.35)}" fill="none" stroke="${P}" stroke-width="${n(u * 0.4)}" marker-end="url(#wb-ar)"/>`;
      }
      break;
    }
    case "table": {
      o += title(w.experiment);
      const cols = 4;
      const rows = 7;
      const x0 = W * 0.04;
      const y0 = H * 0.14;
      const cw = (W * 0.92) / cols;
      const rh = (H * 0.8) / rows;
      o += `<rect x="${n(x0)}" y="${n(y0)}" width="${n(cw * cols)}" height="${n(rh)}" fill="#efeafe"/>`;
      for (let i = 0; i <= cols; i += 1) o += L(x0 + i * cw, y0, x0 + i * cw, y0 + rh * rows, G, u * 0.25);
      for (let j = 0; j <= rows; j += 1) o += L(x0, y0 + j * rh, x0 + cw * cols, y0 + j * rh, G, u * 0.25);
      w.tableHead.forEach((label, i) => { o += tx(x0 + cw * i + cw / 2, y0 + rh * 0.62, label, u * 1.8); });
      break;
    }
    case "bars":
    case "line": {
      o += title(kind === "bars" ? w.barGraph : w.lineGraph);
      const x0 = W * 0.1;
      const y0 = H * 0.85;
      const x1 = W * 0.94;
      const y1 = H * 0.14;
      for (let i = 1; i <= 6; i += 1) o += L(x0, y0 - ((y0 - y1) * i) / 6, x1, y0 - ((y0 - y1) * i) / 6, "#eceff6", u * 0.2);
      o += L(x0, y0, x1, y0, "#1d1d1d", u * 0.4) + L(x0, y0, x0, y1, "#1d1d1d", u * 0.4);
      break;
    }
    case "steps":
      o += title(w.method);
      w.steps.forEach((label, i) => {
        const bw = W * 0.165;
        const x = W * 0.03 + i * (bw + W * 0.028);
        o += box(x, H * 0.25, bw, H * 0.6) + tx(x + bw / 2, H * 0.33, `${i + 1}. ${label}`, u * 1.8);
        if (i < 4) o += tx(x + bw + W * 0.014, H * 0.56, "→", u * 3);
      });
      break;
    case "venn":
      o += title(w.vennTitle)
        + `<circle cx="${n(W * 0.38)}" cy="${n(H * 0.56)}" r="${n(H * 0.36)}" fill="#e5dbff66" stroke="${P}" stroke-width="${n(u * 0.3)}"/><circle cx="${n(W * 0.62)}" cy="${n(H * 0.56)}" r="${n(H * 0.36)}" fill="#d3f9ec66" stroke="#12b886" stroke-width="${n(u * 0.3)}"/>`
        + tx(W * 0.5, H * 0.95, w.vennMiddle, u * 1.6, "#888");
      break;
    case "chain":
      o += title(w.chain);
      for (let i = 0; i < 4; i += 1) {
        const bw = W * 0.18;
        const x = W * 0.04 + i * W * 0.245;
        o += box(x, H * 0.35, bw, H * 0.32) + tx(x + bw / 2, H * 0.63, w.chainSteps[i], u * 1.5, "#888");
        if (i < 3) o += tx(x + bw + W * 0.033, H * 0.54, "→", u * 4);
      }
      break;
    case "tree": {
      o += title(w.classify);
      const bw = W * 0.22;
      const bh = H * 0.13;
      o += box(W / 2 - bw / 2, H * 0.13, bw, bh) + L(W / 2, H * 0.26, W / 2, H * 0.36, P, u * 0.3) + L(W * 0.27, H * 0.36, W * 0.73, H * 0.36, P, u * 0.3);
      for (const x of [0.27, 0.73]) {
        o += L(W * x, H * 0.36, W * x, H * 0.43, P, u * 0.3) + box(W * x - bw / 2, H * 0.43, bw, bh) + L(W * x, H * 0.56, W * x, H * 0.64, P, u * 0.3) + L(W * (x - 0.12), H * 0.64, W * (x + 0.12), H * 0.64, P, u * 0.3);
        for (const d of [-0.12, 0.12]) o += L(W * (x + d), H * 0.64, W * (x + d), H * 0.7, P, u * 0.3) + box(W * (x + d) - bw * 0.42, H * 0.7, bw * 0.84, bh);
      }
      break;
    }
    case "label":
      o += title(w.parts) + `<rect x="${n(W * 0.3)}" y="${n(H * 0.14)}" width="${n(W * 0.4)}" height="${n(H * 0.78)}" rx="${n(u * 2)}" fill="none" stroke="${G}" stroke-width="${n(u * 0.3)}" stroke-dasharray="${n(u * 1.5)} ${n(u)}"/>`;
      for (const y of [0.25, 0.45, 0.65, 0.85]) o += L(W * 0.08, H * y, W * 0.3, H * y, P, u * 0.25) + L(W * 0.7, H * y, W * 0.92, H * y, P, u * 0.25);
      break;
    case "kwl":
      o += title(w.topic);
      w.kwl.forEach((label, i) => {
        const bw = W * 0.3;
        const x = W * 0.035 + i * W * 0.32;
        o += box(x, H * 0.13, bw, H * 0.82) + `<rect x="${n(x)}" y="${n(H * 0.13)}" width="${n(bw)}" height="${n(u * 5)}" rx="${n(u)}" fill="#efeafe"/>` + tx(x + bw / 2, H * 0.13 + u * 3.4, label, u * 2);
      });
      break;
    case "obs":
      o += title(w.observe);
      for (let i = 0; i < 5; i += 1) {
        const y = H * 0.13 + i * H * 0.17;
        o += box(W * 0.04, y, W * 0.92, H * 0.15, G, "#fff") + tx(W * 0.055, y + u * 3, w.date, u * 1.6, P, "start")
          + `<rect x="${n(W * 0.75)}" y="${n(y + u)}" width="${n(W * 0.19)}" height="${n(H * 0.15 - u * 2)}" fill="none" stroke="${G}" stroke-dasharray="${n(u)} ${n(u * 0.6)}"/>`;
      }
      break;
    case "cmp":
      o += title(w.compare) + box(W * 0.04, H * 0.13, W * 0.44, H * 0.82, P, "#fff") + box(W * 0.52, H * 0.13, W * 0.44, H * 0.82, "#12b886", "#fff") + L(W * 0.06, H * 0.22, W * 0.46, H * 0.22, G, u * 0.25) + L(W * 0.54, H * 0.22, W * 0.94, H * 0.22, "#9fe3cc", u * 0.25);
      break;
    default:
      break;
  }
  return o;
}

/** A whole standalone SVG document (for thumbnails and for drawing onto a canvas when saving). */
export function templateSvg(kind: string, W: number, H: number, lang: "th" | "en" = "th", background?: string): string {
  const fill = background ? `<rect width="${n(W)}" height="${n(H)}" fill="${background}"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(W)} ${n(H)}" width="${n(W)}" height="${n(H)}">${fill}${drawTemplate(kind, W, H, lang)}</svg>`;
}
