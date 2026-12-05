import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createAnonClient } from "@/lib/supabase/anon";
import { withTimeout } from "@/lib/asyncTimeout";
import { SUBJECT_INFO, gradeLabel, getLibrarySet, type LibrarySet } from "@/lib/liveQuizLibrary";
import { choiceLetter, type LiveLang } from "@/lib/liveQuizText";
import { shapeThaiForOg } from "@/lib/thaiOgShaping";
import { clipText as clip, shareTitleSize as titleSize } from "@/lib/libraryShare";

/*
 * The picture LINE / Facebook show when a library set link is pasted (ครูเลือกแบบ A, 5 ธ.ค.):
 * the first question drawn like the game screen, the set name, and "เล่นฟรี ไม่ต้องสมัคร".
 * Thai text goes through shapeThaiForOg (see that file for why) and uses the bold Anuphan
 * built by scripts/og-font/build_og_font.py.
 */

export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 };
export const SHARE_IMAGE_ALT = "ตัวอย่างเกมจาก KruAorry";
export const SHARE_IMAGE_ALT_EN = "A game from KruAorry";

const WORDS = {
  th: { library: "เกมจากเพื่อนครู", tagline: "เลือกเกม แล้วกดเล่นได้เลย ไม่ต้องสมัคร", picture: "รูปภาพ", count: (n: number) => `${n} ข้อ · เกมจากเพื่อนครู`, play: "เล่นฟรี ไม่ต้องสมัคร" },
  en: { library: "Teacher Games", tagline: "Pick a game and play right away, no sign-up", picture: "Picture", count: (n: number) => `${n} questions · Teacher Games`, play: "Play free, no sign-up" },
};

const fontsReady = Promise.all([
  readFile(join(process.cwd(), "src/fonts/og/anuphan-og-latin-700.ttf")),
  readFile(join(process.cwd(), "src/fonts/og/anuphan-og-thai-700.ttf")),
  readFile(join(process.cwd(), "src/assets/og-mascot.png")),
]);

const INK = "#221b33";
const CHOICE_COLORS = ["#ffc9df", "#dcd1ff", "#bfeedd", "#ffd9b8"];
const TONES: Record<string, { bg: string; fg: string }> = {
  pink: { bg: "#ffe4ef", fg: "#b3265f" },
  blue: { bg: "#e0ecff", fg: "#1d4ed8" },
  amber: { bg: "#ffecc7", fg: "#92400e" },
  green: { bg: "#d4f3e5", fg: "#166534" },
  purple: { bg: "#ede7ff", fg: "#5c41b2" },
  red: { bg: "#ffdcdf", fg: "#b91c1c" },
  ink: { bg: "#f1eff7", fg: "#4a3f63" },
};

const t = (text: string) => shapeThaiForOg(text);

async function loadSet(code: string): Promise<LibrarySet | null> {
  const client = createAnonClient();
  if (!client) return null;
  const result = await withTimeout(getLibrarySet(client, code), "library share image", 4000);
  if (!result.ok || !result.value.ok) return null;
  return result.value.value;
}

function Logo({ mascot }: { mascot: string }) {
  return (
    <div style={{ position: "absolute", right: 44, bottom: 34, display: "flex", alignItems: "center", gap: 12, fontSize: 34, color: INK }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- drawn by next/og, not a page */}
      <img src={mascot} width={56} height={56} style={{ borderRadius: 28 }} alt="" />
      KruAorry
    </div>
  );
}

function GenericCard({ mascot, lang }: { mascot: string; lang: LiveLang }) {
  const w = WORDS[lang];
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 80px", background: "linear-gradient(135deg, #f6f3ff 0%, #ffe4ef 100%)", fontFamily: "OgLatin, OgThai", color: INK, position: "relative" }}>
      <div style={{ fontSize: 72 }}>{t(w.library)}</div>
      <div style={{ fontSize: 36, color: "#4a3f63", marginTop: 12 }}>{t(w.tagline)}</div>
      <Logo mascot={mascot} />
    </div>
  );
}

function SetCard({ set, mascot, lang }: { set: LibrarySet; mascot: string; lang: LiveLang }) {
  const w = WORDS[lang];
  const info = SUBJECT_INFO[set.subject];
  const tone = TONES[info.tone] ?? TONES.ink;
  const first = set.questions[0];
  const choices = (first?.choices ?? []).slice(0, 4);
  const title = clip(set.title, 48);
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", background: "linear-gradient(135deg, #f6f3ff 0%, #ffe4ef 100%)", fontFamily: "OgLatin, OgThai", color: INK, position: "relative", padding: "0 44px" }}>
      <div style={{ width: 560, display: "flex", flexDirection: "column", background: "#fff", borderRadius: 34, padding: 30, boxShadow: "12px 12px 0 #c3b0fc", marginBottom: 20 }}>
        <div style={{ display: "flex", justifyContent: "center", textAlign: "center", fontSize: 34, lineHeight: 1.35, marginBottom: 22 }}>
          {t(clip(first?.text || set.title, 60))}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
          {choices.map((choice, index) => (
            <div key={index} style={{ width: 242, minHeight: 88, display: "flex", alignItems: "center", gap: 12, background: CHOICE_COLORS[index], borderRadius: 20, padding: "16px 16px", fontSize: 26, lineHeight: 1.25 }}>
              <div style={{ width: 40, height: 40, borderRadius: 20, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontSize: 24 }}>
                {t(choiceLetter(index, lang))}
              </div>
              <div style={{ display: "flex", flex: 1 }}>{t(clip(choice || w.picture, 22))}</div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", marginLeft: 46, marginBottom: 40 }}>
        <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
          <div style={{ background: tone.bg, color: tone.fg, borderRadius: 99, padding: "6px 18px", fontSize: 26 }}>{t(info[lang])}</div>
          <div style={{ background: "#ede7ff", color: "#4a3f63", borderRadius: 99, padding: "6px 18px", fontSize: 26 }}>{t(gradeLabel(set.grade, lang))}</div>
        </div>
        <div style={{ display: "flex", fontSize: titleSize(title), lineHeight: 1.18 }}>{t(title)}</div>
        <div style={{ display: "flex", fontSize: 28, color: "#4a3f63", margin: "12px 0 26px" }}>{t(w.count(set.questionCount))}</div>
        <div style={{ display: "flex", alignSelf: "flex-start", alignItems: "center", gap: 12, background: "#7d5cee", color: "#fff", borderRadius: 99, padding: "14px 30px", fontSize: 30 }}>
          <svg width="26" height="26" viewBox="0 0 24 24"><path d="M6 3.5 L20.5 12 L6 20.5 Z" fill="#fff" /></svg>
          {t(w.play)}
        </div>
      </div>
      <Logo mascot={mascot} />
    </div>
  );
}

/** The share picture for /games/<code> (or /en/games/<code>). Falls back to a plain "เกมจากเพื่อนครู" card. */
export async function renderShareImage(code: string, lang: LiveLang = "th"): Promise<ImageResponse> {
  return drawShareImage(await loadSet(code).catch(() => null), lang);
}

/** Draws the picture for one set (or the plain card when there is none). */
export async function drawShareImage(set: LibrarySet | null, lang: LiveLang = "th"): Promise<ImageResponse> {
  const [latin, thai, mascotPng] = await fontsReady;
  const mascot = `data:image/png;base64,${mascotPng.toString("base64")}`;
  return new ImageResponse(set ? <SetCard set={set} mascot={mascot} lang={lang} /> : <GenericCard mascot={mascot} lang={lang} />, {
    ...SHARE_IMAGE_SIZE,
    fonts: [
      { name: "OgLatin", data: latin, weight: 700, style: "normal" },
      { name: "OgThai", data: thai, weight: 700, style: "normal" },
    ],
    headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" },
  });
}
