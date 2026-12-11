// Browser test for ไวท์บอร์ดครู (/whiteboard), run against a built site:
//   npm run build && npx next start -p 3100   (in another terminal)
//   npm run test:whiteboard-e2e               (WB_BASE=http://localhost:3100, WB_SHOTS=<folder> for pictures)
// It opens the board in the test mode (?wbdemo=1, never available on kruaorry.com), so no account is
// needed and nothing reaches a database. It needs Playwright with Chromium on the machine (not a
// project dependency): `npx playwright install chromium` once, if it is not there.
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright is not installed on this machine: npx playwright install chromium");
  process.exit(2);
}

const BASE = process.env.WB_BASE ?? "http://localhost:3100";
const SHOTS = process.env.WB_SHOTS ?? "";
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const shot = (page, name, options = {}) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png`, ...options }) : Promise.resolve());

const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok: Boolean(ok), detail: String(detail) });
// Requests that fail only off Vercel or without the Supabase settings (analytics, link prefetch).
const IGNORED = /ERR_TUNNEL_CONNECTION_FAILED|va\.vercel-scripts|_vercel\/insights|status of 404|status of 500/;
const THAI_MARKS = ["ั", "ิ", "ี", "ึ", "ื", "ุ", "ู", "็", "่", "้", "๊", "๋", "์"];

/** A plain orange 200 × 100 PNG made here, so the test needs no picture file. */
function samplePng() {
  const w = 200;
  const h = 100;
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => [255, 120, 0]).flat())]);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]).toString("base64");
}
const PNG = samplePng();

const stored = async (page) => {
  await page.waitForTimeout(350);
  return page.evaluate(() => JSON.parse(localStorage.getItem("ka-wb-v1:demo")));
};
const inkPixels = (page) => page.evaluate(() => {
  const c = document.querySelector(".wb-ink");
  const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n += 1;
  return n;
});
/** Opens the test board and adds the sample pages (a first visit starts on one blank page). */
async function openWithExamples(page) {
  await page.goto(`${BASE}/whiteboard?wbdemo=1`);
  await page.waitForSelector(".wb-paper");
  await page.getByRole("button", { name: "✨ ดูตัวอย่าง" }).click();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
}
const paperBox = (page) => page.locator(".wb-paper").boundingBox();

async function openBoard(browser, viewport, { hasTouch = false, colorScheme = "light" } = {}) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch, colorScheme, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error" && !IGNORED.test(m.text())) errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  return { context, page, errors };
}

/** Everything a teacher does, at one screen size. */
async function fullRun(browser, label, viewport, hasTouch) {
  const { context, page, errors } = await openBoard(browser, viewport, { hasTouch });

  await page.goto(`${BASE}/whiteboard`);
  await page.waitForTimeout(800);
  check(`${label}: guest intro`, await page.getByRole("heading", { name: "ไวท์บอร์ดออนไลน์สำหรับสอนหน้าห้อง" }).isVisible());
  check(`${label}: sign-up returns to the board`, (await page.getByRole("link", { name: "สมัครฟรี" }).getAttribute("href")) === "/login?mode=signup&next=%2Fwhiteboard");
  await shot(page, `${label}-guest`);

  await page.goto(`${BASE}/whiteboard?wbdemo=1`);
  await page.waitForSelector(".wb-paper");
  await page.waitForTimeout(800);
  let st = await stored(page);
  check(`${label}: first open is one blank page`, st?.pages.length === 1 && st.pages[0].paper === "wide" && st.pages[0].bg === "th4"
    && !st.pages[0].strokes.length && !st.pages[0].objs.length && !st.pages[0].pieces.length);
  check(`${label}: welcome shows on the first open`, await page.getByText("ลองเขียนได้เลย").isVisible());
  await shot(page, `${label}-first-open`);
  await page.getByRole("button", { name: "✨ ดูตัวอย่าง" }).click();
  st = await stored(page);
  check(`${label}: examples add 3 pages after the blank one`, st.pages.length === 4 && st.cur === 1 && st.pages[1].pieces.length === 6
    && !st.pages[0].objs.length && !st.pages[0].pieces.length);
  check(`${label}: examples close the welcome`, (await page.getByText("ลองเขียนได้เลย").count()) === 0);
  await shot(page, `${label}-board`);

  await page.getByRole("button", { name: "เพิ่มหน้า" }).click();
  st = await stored(page);
  check(`${label}: add a page`, st.pages.length === 5 && st.cur === 4);
  await page.getByRole("button", { name: "ไม่มีเส้น" }).click();

  let b = await paperBox(page);
  const drag = async (x0, y0, x1, y1) => {
    await page.mouse.move(b.x + b.width * x0, b.y + b.height * y0);
    await page.mouse.down();
    for (let i = 1; i <= 10; i += 1) await page.mouse.move(b.x + b.width * (x0 + ((x1 - x0) * i) / 10), b.y + b.height * (y0 + ((y1 - y0) * i) / 10));
    await page.mouse.up();
  };
  await drag(0.1, 0.8, 0.5, 0.85);
  const ink1 = await inkPixels(page);
  check(`${label}: draw`, ink1 > 50, ink1);
  await page.getByRole("button", { name: "ยางลบ" }).click();
  await drag(0.1, 0.82, 0.5, 0.83);
  const ink2 = await inkPixels(page);
  check(`${label}: eraser`, ink2 < ink1, `${ink1} -> ${ink2}`);
  await page.getByRole("button", { name: "ยางลบ" }).click();
  await page.getByRole("button", { name: "ย้อนกลับ", exact: true }).click();
  check(`${label}: undo the eraser`, (await inkPixels(page)) >= ink1 * 0.9);
  await page.getByRole("button", { name: "ย้อนกลับ", exact: true }).click();
  check(`${label}: undo the line`, (await inkPixels(page)) === 0);

  await page.locator('[data-template="clock"]').click();
  await page.waitForTimeout(900);
  b = await paperBox(page);
  st = await stored(page);
  let obj = st.pages[4].objs[0];
  check(`${label}: insert a template`, obj?.t === "clock");
  const mv = page.locator(".wb-gr--mv").first();
  check(`${label}: a new item is selected`, await mv.evaluate((el) => getComputedStyle(el).opacity === "1"));
  const mb = await mv.boundingBox();
  await page.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2);
  await page.mouse.down();
  await page.mouse.move(mb.x + 60, mb.y + 30, { steps: 5 });
  await page.mouse.up();
  st = await stored(page);
  check(`${label}: move a template`, st.pages[4].objs[0].x > obj.x);
  obj = st.pages[4].objs[0];
  const rs = await page.locator(".wb-gr--rs").first().boundingBox();
  await page.mouse.move(rs.x + rs.width / 2, rs.y + rs.height / 2);
  await page.mouse.down();
  await page.mouse.move(rs.x + 50, rs.y + 50, { steps: 5 });
  await page.mouse.up();
  st = await stored(page);
  check(`${label}: resize a template`, st.pages[4].objs[0].w > obj.w);
  await page.mouse.click(b.x + b.width * 0.95, b.y + b.height * 0.95);
  const o = (await stored(page)).pages[4].objs[0];
  const strokes = (await stored(page)).pages[4].strokes.length;
  await page.mouse.click(b.x + b.width * (o.x + o.w / 2), b.y + b.height * o.y + (b.width * o.h) / 2);
  st = await stored(page);
  check(`${label}: a tap selects without a dot`, st.pages[4].strokes.length === strokes && (await page.locator(".wb-gr--mv.is-visible").count()) === 1);

  await page.getByRole("button", { name: "ข้อความ", exact: true }).first().click();
  await page.locator(".wb-dlg__text").fill("ข้อ 1) 25 + 17 = ?");
  await page.getByRole("dialog").getByRole("button", { name: "ใหญ่", exact: true }).click();
  await page.getByRole("button", { name: "ตกลง" }).click();
  st = await stored(page);
  check(`${label}: add text`, st.pages[4].objs.some((x) => x.t === "_txt" && x.fs === 0.07));
  await page.locator(".wb-gr--ed").first().click({ force: true });
  await page.locator(".wb-dlg__text").fill("แก้แล้ว");
  await page.getByRole("button", { name: "ตกลง" }).click();
  check(`${label}: edit text`, (await stored(page)).pages[4].objs.some((x) => x.txt === "แก้แล้ว"));
  await page.locator(".wb-gr--ed").first().click({ force: true });
  await page.locator(".wb-dlg__text").fill("");
  await page.getByRole("button", { name: "ตกลง" }).click();
  check(`${label}: empty text deletes the box`, !(await stored(page)).pages[4].objs.some((x) => x.t === "_txt"));

  await page.evaluate((b64) => {
    const file = new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], "a.png", { type: "image/png" });
    const dt = new DataTransfer();
    dt.items.add(file);
    document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  }, PNG);
  await page.waitForTimeout(1200);
  st = await stored(page);
  check(`${label}: picture by pasting`, st.pages[4].objs.filter((x) => x.t === "_img").length === 1);
  await page.evaluate((b64) => {
    const file = new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], "b.png", { type: "image/png" });
    const dt = new DataTransfer();
    dt.items.add(file);
    const desk = document.querySelector(".wb-desk");
    desk.dispatchEvent(new DragEvent("dragover", { dataTransfer: dt, bubbles: true, cancelable: true }));
    desk.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, PNG);
  await page.waitForTimeout(1200);
  st = await stored(page);
  check(`${label}: picture by dropping`, st.pages[4].objs.filter((x) => x.t === "_img").length === 2);
  check(`${label}: pictures stay out of localStorage`, !JSON.stringify(st).includes("data:image"));

  await page.getByRole("button", { name: "ปิดคำตอบ", exact: true }).first().click({ force: true });
  const cv = await page.locator(".wb-cv").first().boundingBox();
  await page.mouse.click(cv.x + cv.width / 2, cv.y + cv.height / 2);
  check(`${label}: tap a cover to open`, (await stored(page)).pages[4].covers[0].o === true);
  await page.mouse.click(cv.x + cv.width / 2, cv.y + cv.height / 2);
  check(`${label}: tap again to close`, !(await stored(page)).pages[4].covers[0].o);

  await page.getByRole("button", { name: "ม่าน", exact: true }).first().click({ force: true });
  const sh = await page.locator(".wb-sh").boundingBox();
  await page.mouse.move(sh.x + sh.width / 2, sh.y + sh.height / 2);
  await page.mouse.down();
  await page.mouse.move(sh.x + sh.width / 2, sh.y + b.height * 0.3, { steps: 5 });
  await page.mouse.up();
  check(`${label}: drag the shade down`, (await stored(page)).pages[4].shade > 0.4);
  const sh2 = await page.locator(".wb-sh").boundingBox();
  await page.mouse.move(sh2.x + sh2.width / 2, sh2.y + sh2.height / 2);
  await page.mouse.down();
  await page.mouse.move(sh2.x + sh2.width / 2, b.y + b.height + 200, { steps: 5 });
  await page.mouse.up();
  check(`${label}: drag the shade off`, (await stored(page)).pages[4].shade === null);

  await page.locator(".wb-stamps button").first().click();
  check(`${label}: place a letter`, (await stored(page)).pages[4].pieces.length === 1);

  await page.getByRole("button", { name: "A4 แนวตั้ง" }).click();
  await page.waitForTimeout(300);
  const b2 = await paperBox(page);
  check(`${label}: change the paper`, (await stored(page)).pages[4].paper === "a4p" && b2.height > b2.width);
  await page.getByRole("button", { name: "หน้า 1", exact: true }).click();
  check(`${label}: change the page`, (await stored(page)).cur === 0);
  await page.getByRole("button", { name: "หน้า 5", exact: true }).click();
  await page.getByRole("button", { name: "ปิดคำตอบ", exact: true }).first().click({ force: true });
  await page.waitForTimeout(300);

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "บันทึกหน้านี้เป็นรูป" }).click()]);
  const path = await download.path();
  const { readFileSync } = await import("node:fs");
  const png = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, img.width, img.height).data;
    let stripes = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 124) < 6 && Math.abs(d[i + 1] - 92) < 6 && Math.abs(d[i + 2] - 240) < 6) stripes += 1;
    return { w: img.width, h: img.height, stripes };
  }, readFileSync(path).toString("base64"));
  check(`${label}: PNG at A4 300 dpi`, png.w === 2480 && png.h === 3508, `${png.w}×${png.h}`);
  check(`${label}: PNG without buttons or covers`, png.stripes < 2000, png.stripes);

  await page.getByRole("button", { name: "เต็มจอ", exact: true }).click();
  await page.waitForTimeout(500);
  check(`${label}: full screen`, (await page.locator(".wb--focus").count()) === 1 && !(await page.locator(".wb-hd").isVisible()));
  await shot(page, `${label}-fullscreen`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  check(`${label}: leave with Esc`, (await page.locator(".wb--focus").count()) === 0);
  await page.getByRole("button", { name: "เต็มจอ", exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "ออกจากเต็มจอ" }).click();
  check(`${label}: leave with ✕`, (await page.locator(".wb--focus").count()) === 0);

  const before = await stored(page);
  await page.reload();
  await page.waitForSelector(".wb-paper");
  await page.waitForTimeout(1200);
  const after = await stored(page);
  check(`${label}: survives a refresh`, after.pages.length === 5 && after.pages[4].objs.length === before.pages[4].objs.length);
  check(`${label}: welcome only once`, (await page.getByText("ลองเขียนได้เลย").count()) === 0);
  check(`${label}: pictures come back`, (await page.locator(".wb-obj--img img").count()) === 2);

  await page.goto(`${BASE}/en/whiteboard`);
  await page.waitForTimeout(600);
  check(`${label}: English intro`, await page.getByRole("heading", { name: /online whiteboard/i }).isVisible());
  check(`${label}: no console errors`, errors.length === 0, errors.join(" | "));
  await context.close();
}

/** Every Thai vowel and tone mark, at every size: its canvas never cuts it, and it has ink. */
async function marksRun(browser) {
  const { context, page } = await openBoard(browser, { width: 1366, height: 800 });
  await openWithExamples(page);
  // Letters keep line-height 1 (the font shorthand would reset it), so "มี" on page 1 lines up.
  const letters = await page.locator(".wb-pcs .wb-pc:not(:has(canvas))").evaluateAll((els) =>
    els.map((el) => [getComputedStyle(el).lineHeight, getComputedStyle(el).fontSize]));
  check("letters use line-height 1", letters.length > 0 && letters.every(([lh, fs]) => lh === fs), JSON.stringify(letters));
  await page.getByRole("button", { name: "เพิ่มหน้า" }).click();
  for (const size of ["เล็ก", "กลาง", "ใหญ่"]) {
    const card = page.locator(".wb-card", { has: page.locator(".wb-stamps") });
    await card.getByRole("button", { name: size, exact: true }).click();
    for (const tab of ["สระ", "วรรณยุกต์"]) {
      await card.getByRole("tab", { name: tab, exact: true }).click();
      for (const ch of THAI_MARKS) {
        const button = card.locator(".wb-stamps").getByRole("button", { name: ch, exact: true });
        if ((await button.count()) === 0) continue;
        await button.first().click();
        await page.waitForTimeout(60);
        const r = await page.evaluate(() => {
          const canvases = [...document.querySelectorAll(".wb-pcs canvas")];
          const c = canvases[canvases.length - 1];
          const g = c.getContext("2d");
          const { width: w, height: h } = c;
          const d = g.getImageData(0, 0, w, h).data;
          const edge = 2;
          let ink = 0;
          let touches = 0;
          for (let y = 0; y < h; y += 1) {
            for (let x = 0; x < w; x += 1) {
              if (d[(y * w + x) * 4 + 3] < 16) continue;
              ink += 1;
              if (x < edge || y < edge || x >= w - edge || y >= h - edge) touches += 1;
            }
          }
          return { ink, touches, w, h };
        });
        check(`mark ${ch} (${size}) is whole`, r.ink > 10 && r.touches === 0, JSON.stringify(r));
      }
    }
  }
  await context.close();
}

/** 1470 × 800 in light and dark: one-row top bar, readable headings, the Vercel Toolbar kept clear. */
async function wideRun(browser, scheme) {
  const { context, page, errors } = await openBoard(browser, { width: 1470, height: 800 }, { colorScheme: scheme });
  await openWithExamples(page);
  await page.waitForTimeout(600);
  const row = await page.evaluate(() => {
    const mid = (el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
    const bar = document.querySelector(".wb-bar");
    const items = [...bar.querySelectorAll(":scope > h1, .wb-grp, :scope > button")].filter((el) => el.offsetParent);
    const mids = items.map(mid);
    return { spread: Math.max(...mids) - Math.min(...mids), count: items.length, classes: bar.className };
  });
  check(`${scheme} 1470: the top bar is one row (⌃ ⇥ included)`, row.spread < 6 && row.count >= 8, JSON.stringify(row));

  // Text must stand out from what is behind it (WCAG contrast ≥ 4.5 for normal text).
  const contrast = await page.evaluate(() => {
    const parse = (c) => (c.match(/[\d.]+/g) ?? []).map(Number);
    const lum = ([r, g, b]) => {
      const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const bgOf = (el) => {
      for (let e = el; e; e = e.parentElement) {
        const c = parse(getComputedStyle(e).backgroundColor);
        if (c.length >= 3 && (c.length < 4 || c[3] > 0.5)) return c;
      }
      return [255, 255, 255];
    };
    const ratio = (el) => {
      const a = lum(parse(getComputedStyle(el).color));
      const b = lum(bgOf(el));
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    };
    const bad = [];
    for (const el of document.querySelectorAll(".wb-demo, .wb h1, .wb h2, .wb h3, .wb-lbl, .wb-note, .wb-chips button, .wb-thumbs button, .wb-tools small, .wb-pages button, .wb-hd a, .wb-timer, .wb-tbtn")) {
      if (!el.offsetParent || !el.textContent.trim()) continue;
      const r = ratio(el);
      if (r < 4.5) bad.push(`${el.className || el.tagName}:"${el.textContent.trim().slice(0, 16)}" ${r.toFixed(2)}`);
    }
    return bad;
  });
  check(`${scheme} 1470: all text readable (contrast ≥ 4.5)`, contrast.length === 0, contrast.join(" | "));

  // A stand-in for the Vercel Toolbar's round button (only on Preview): never over the right panel,
  // hidden in full screen.
  await page.evaluate(() => {
    const fake = document.createElement("vercel-live-feedback");
    Object.assign(fake.style, { position: "fixed", right: "0", top: "50%", width: "44px", height: "44px", display: "block", zIndex: "2147483647" });
    document.body.appendChild(fake);
  });
  await page.waitForTimeout(200);
  const clear = await page.evaluate(() => {
    const t = document.querySelector("vercel-live-feedback").getBoundingClientRect();
    const s = document.querySelector(".wb-side").getBoundingClientRect();
    return t.left >= s.right;
  });
  check(`${scheme} 1470: Vercel Toolbar clear of the right panel`, clear);
  await shot(page, `wide-${scheme}`);
  await page.getByRole("button", { name: "เต็มจอ", exact: true }).click();
  await page.waitForTimeout(400);
  check(`${scheme} 1470: Vercel Toolbar hidden in full screen`, await page.evaluate(() => getComputedStyle(document.querySelector("vercel-live-feedback")).display === "none"));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  if (scheme === "light") {
    // A close look at "มี" on page 1: the vowel sits whole on the consonant.
    const pcs = await page.locator(".wb-pcs .wb-pc").evaluateAll((els) => els.slice(2, 4).map((el) => el.getBoundingClientRect().toJSON()));
    const left = Math.min(...pcs.map((r) => r.left)) - 20;
    const top = Math.min(...pcs.map((r) => r.top)) - 20;
    const right = Math.max(...pcs.map((r) => r.right)) + 20;
    const bottom = Math.max(...pcs.map((r) => r.bottom)) + 20;
    const zoom = await browser.newContext({ viewport: { width: 1470, height: 800 }, deviceScaleFactor: 3 });
    const zp = await zoom.newPage();
    await openWithExamples(zp);
    await zp.waitForTimeout(400);
    await shot(zp, "zoom-mii", { clip: { x: left, y: top, width: right - left, height: bottom - top } });
    await zoom.close();
  }
  check(`${scheme} 1470: no console errors`, errors.length === 0, errors.join(" | "));
  await context.close();
}

/** A member who already has a board: it comes back exactly as saved, with no welcome. */
async function existingRun(browser) {
  const { context, page, errors } = await openBoard(browser, { width: 1366, height: 800 });
  const mine = {
    v: 1,
    cur: 1,
    pages: [
      { paper: "a4p", bg: "grid", strokes: [{ c: "v", w: 6, p: [[0.1, 0.1], [0.5, 0.5]] }], objs: [{ t: "_txt", txt: "งานของครู", fs: 0.05, c: "k", x: 0.1, y: 0.1, w: 0.5, h: 0.1 }], pieces: [], covers: [], shade: null, undo: [] },
      { paper: "wide", bg: "blank", strokes: [], objs: [], pieces: [{ ch: "ก", k: "c", x: 0.2, y: 0.2, s: 0.1 }], covers: [], shade: null, undo: [] },
    ],
  };
  await page.goto(`${BASE}/whiteboard`);
  await page.evaluate((board) => localStorage.setItem("ka-wb-v1:demo", JSON.stringify(board)), mine);
  await page.goto(`${BASE}/whiteboard?wbdemo=1`);
  await page.waitForSelector(".wb-paper");
  await page.waitForTimeout(600);
  let st = await stored(page);
  check("existing member: board unchanged", st.pages.length === 2 && st.cur === 1 && st.pages[0].paper === "a4p" && st.pages[0].strokes.length === 1
    && st.pages[0].objs[0]?.txt === "งานของครู" && st.pages[1].pieces[0]?.ch === "ก", JSON.stringify(st).slice(0, 300));
  check("existing member: no welcome", (await page.getByText("ลองเขียนได้เลย").count()) === 0);
  await page.getByRole("button", { name: "✨ ดูตัวอย่าง" }).click();
  st = await stored(page);
  check("existing member: examples go after their pages", st.pages.length === 5 && st.cur === 2 && st.pages[0].objs[0]?.txt === "งานของครู"
    && st.pages[1].pieces[0]?.ch === "ก" && st.pages[2].pieces.length === 6);
  check("existing member: no console errors", errors.length === 0, errors.join(" | "));
  await context.close();
}

const browser = await chromium.launch();
try {
  await fullRun(browser, "desktop", { width: 1366, height: 800 }, false);
  await fullRun(browser, "mobile", { width: 390, height: 844 }, true);
  await existingRun(browser);
  await marksRun(browser);
  await wideRun(browser, "light");
  await wideRun(browser, "dark");
} finally {
  await browser.close();
}

for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.name}${r.ok || !r.detail ? "" : `  (${r.detail})`}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
