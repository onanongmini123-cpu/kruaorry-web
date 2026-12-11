import { PublicTopBar } from "@/components/PublicTopBar";
import { drawTemplate } from "@/lib/whiteboard/templates";
import { WHITEBOARD_TEXT } from "@/lib/whiteboard/text";
import { SARABUN_CLASSES } from "./font";
import { SignupLink } from "./SignupLink";

/**
 * The guest page of /whiteboard (what it is · สมัครฟรี · เข้าสู่ระบบ). Drawn on the server, so
 * search engines read it; members see the board instead once the browser knows they are signed in.
 */
export function WhiteboardIntro({ lang }: { lang: "th" | "en" }) {
  const t = WHITEBOARD_TEXT[lang];
  const self = lang === "en" ? "/en/whiteboard" : "/whiteboard";
  const login = lang === "en" ? "/en/login" : "/login";
  const next = encodeURIComponent(self);
  const w = 480;
  const h = 300;
  return (
    <>
      <PublicTopBar
        actionHref={`${login}?next=${next}`}
        actionLabel={t.signIn}
        lang={{ current: lang, thHref: "/whiteboard", enHref: "/en/whiteboard", label: lang === "en" ? "Language" : "ภาษา" }}
      />
      <main className={`wb-guest ${SARABUN_CLASSES}`}>
        <div>
          <span className="wb-guest__badge">{t.badge}</span>
          <h1>{t.heading}</h1>
          <ul>
            {t.bullets.map((line) => <li key={line}>{line}</li>)}
          </ul>
          <div className="wb-guest__actions">
            <SignupLink href={`${login}?mode=signup&next=${next}`} lang={lang} className="wb-guest__primary">{t.signUp}</SignupLink>
            <a href={`${login}?next=${next}`} className="wb-guest__secondary">{t.signIn}</a>
          </div>
          <p className="wb-guest__note">{t.guestNote}</p>
        </div>
        <div className="wb-guest__shot" aria-hidden="true">
          <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%">
            <g dangerouslySetInnerHTML={{ __html: drawTemplate("th4", w, h, lang) }} />
            <text x={w * 0.06} y={h * 0.25} fontSize={w * 0.1} fontWeight={700} className="wb-guest__ink">
              <tspan fill="#1f5fd6">ม</tspan><tspan fill="#e0312f">า</tspan>
              <tspan dx={w * 0.04} fill="#1f5fd6">ม</tspan><tspan fill="#e0312f">ี</tspan>
              <tspan dx={w * 0.04} fill="#e0312f">โ</tspan><tspan fill="#1f5fd6">ม</tspan>
            </text>
            <text x={w * 0.06} y={h * 0.62} fontSize={w * 0.1} fontWeight={700} fontFamily="Arial, sans-serif">
              <tspan fill="#1f5fd6">c</tspan><tspan fill="#e0312f">a</tspan><tspan fill="#1f5fd6">t</tspan>
            </text>
          </svg>
        </div>
      </main>
    </>
  );
}
