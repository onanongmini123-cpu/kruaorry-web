import { Inbox } from "lucide-react";
import { authText } from "@/lib/authText";
import type { LiveLang } from "@/lib/liveQuizText";

interface CheckEmailGuideProps {
  /** The address the visitor typed; shown so a typo is easy to spot. */
  email?: string;
  /** The English sign-in page (/en/login) shows the same guide in English. */
  lang?: LiveLang;
}

/** Tells a new member where the confirmation e-mail lands and what it is called. */
export function CheckEmailGuide({ email, lang = "th" }: CheckEmailGuideProps) {
  const address = email?.trim();
  const words = authText(lang).checkEmail;
  return (
    <div className="kru-check-email">
      {address ? (
        <p className="kru-check-email__to">
          <Inbox size={16} aria-hidden="true" />
          <span>
            {words.sentTo} <strong>{address}</strong>
          </span>
        </p>
      ) : null}
      <ol className="kru-check-email__tips">
        {words.tips.map((tip) => (
          <li key={tip.title}>
            <strong>{tip.title}</strong>
            <span>{tip.detail}</span>
          </li>
        ))}
      </ol>
      <style>{`
        .kru-check-email { margin: var(--sp-2) 0 var(--sp-4); font-size: var(--fs-13); color: var(--text-muted); }
        .kru-check-email__to { display: flex; align-items: flex-start; gap: var(--sp-2); margin: 0 0 var(--sp-3); color: var(--text-default, inherit); overflow-wrap: anywhere; }
        .kru-check-email__to svg { flex: 0 0 auto; margin-top: 2px; color: var(--purple-600); }
        .kru-check-email__tips { display: grid; gap: var(--sp-2); margin: 0; padding-left: 1.25em; }
        .kru-check-email__tips li { line-height: 1.5; }
        .kru-check-email__tips strong { display: block; color: var(--text-default, inherit); font-weight: var(--fw-semibold); }
      `}</style>
    </div>
  );
}
