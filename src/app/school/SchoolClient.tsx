"use client";

import { useEffect, useState } from "react";
import { SCHOOL_TEXT as T, lineShareUrl } from "@/lib/schoolPack";
import { LineButton } from "./LineButton";

/** Copy the message for the principal into the clipboard, with a fallback for older browsers. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const box = document.createElement("textarea");
    box.value = text;
    box.setAttribute("readonly", "");
    box.style.position = "fixed";
    box.style.opacity = "0";
    document.body.appendChild(box);
    box.select();
    const ok = document.execCommand("copy");
    box.remove();
    return ok;
  }
}

/** Two buttons side by side: copy the ready-made message, or send it on LINE. The message is not shown. */
export function PrincipalShare({ message }: { message: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!(await copyText(message))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };
  return (
    <div className="kru-school-pair">
      <button type="button" className="kru-btn kru-btn--secondary" onClick={copy} aria-live="polite">
        📋 {copied ? T.copied : T.copy}
      </button>
      <LineButton href={lineShareUrl(message)} placement="share_principal">{T.shareLine}</LineButton>
    </div>
  );
}

/** Opens the details accordion so the paper copy for the principal has everything. */
function openAllDetails() {
  document.querySelectorAll<HTMLDetailsElement>(".kru-school details").forEach((el) => { el.open = true; });
}

export function PrintButton() {
  return (
    <button type="button" className="kru-school-print" onClick={() => { openAllDetails(); window.print(); }}>
      🖨️ {T.print}
    </button>
  );
}

/** Ctrl+P / the browser's own print also opens the accordion first, and closes it again after. */
export function PrintOpensDetails() {
  useEffect(() => {
    let opened: HTMLDetailsElement[] = [];
    const before = () => {
      opened = [...document.querySelectorAll<HTMLDetailsElement>(".kru-school details:not([open])")];
      opened.forEach((el) => { el.open = true; });
    };
    const after = () => {
      opened.forEach((el) => { el.open = false; });
      opened = [];
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
  return null;
}
