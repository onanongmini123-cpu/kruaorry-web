"use client";

import { useEffect } from "react";

/**
 * The root layout writes <html lang="th"> for the whole site. The English pages under /en say
 * so on their own wrapper (screen readers and translators read that); this also corrects the
 * <html> tag while an English page is open, and puts it back when the visitor leaves.
 */
export function HtmlLang({ lang }: { lang: string }) {
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.lang;
    root.lang = lang;
    return () => {
      root.lang = previous;
    };
  }, [lang]);
  return null;
}
