"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type ReactNode } from "react";
import { isPermanentAuthUser } from "@/lib/authIdentity";
import { fetchEntitlementsResult } from "@/lib/data";
import { createClient } from "@/lib/supabase/client";
import { WHITEBOARD_GATING, isWhiteboardPro, whiteboardDemoAllowed } from "@/lib/whiteboard/gating";
import { WHITEBOARD_TEXT } from "@/lib/whiteboard/text";

// The board's code is loaded only for members (guests and search engines get the intro alone).
const Board = dynamic(() => import("./Board"), {
  ssr: false,
  loading: () => <p className="wb-loading" role="status">…</p>,
});

type Viewer =
  | { status: "checking" }
  | { status: "guest" }
  | { status: "member"; userId: string; isPro: boolean; demo: boolean };

/**
 * Decides, in the browser, between the guest intro (the server-drawn `children`) and the board.
 * The server never looks at the session for this page, so it stays a static file.
 */
export function WhiteboardApp({ lang, children }: { lang: "th" | "en"; children: ReactNode }) {
  const [viewer, setViewer] = useState<Viewer>({ status: "checking" });

  useEffect(() => {
    let cancelled = false;
    if (whiteboardDemoAllowed(window.location.search, window.location.hostname, process.env.NEXT_PUBLIC_WB_DEMO)) {
      void Promise.resolve().then(() => {
        if (!cancelled) setViewer({ status: "member", userId: "demo", isPro: false, demo: true });
      });
      return () => {
        cancelled = true;
      };
    }
    let seen: string | null = null;
    const supabase = createClient();
    const apply = async (user: { id: string; is_anonymous?: boolean } | null | undefined) => {
      if (cancelled) return;
      if (!user || !isPermanentAuthUser(user)) {
        seen = null;
        setViewer({ status: "guest" });
        return;
      }
      if (seen === user.id) return;
      seen = user.id;
      let isPro = false;
      if (WHITEBOARD_GATING) {
        const result = await fetchEntitlementsResult(supabase);
        // If the plan cannot be read, treat the member as free; the board itself still works.
        isPro = isWhiteboardPro(result.entitlements?.planId);
      }
      if (!cancelled) setViewer({ status: "member", userId: user.id, isPro, demo: false });
    };
    supabase.auth.getSession().then(({ data }) => apply(data.session?.user)).catch(() => apply(null));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      void apply(session?.user);
    });
    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
    };
  }, []);

  if (viewer.status === "member") {
    return <Board key={viewer.userId} lang={lang} userId={viewer.userId} isPro={viewer.isPro} demo={viewer.demo} />;
  }
  return (
    <div className="wb-intro" aria-busy={viewer.status === "checking"} data-checking={viewer.status === "checking" ? "" : undefined}>
      {children}
      {viewer.status === "checking" && <span className="wb-sr" role="status">{WHITEBOARD_TEXT[lang].checking}</span>}
    </div>
  );
}
