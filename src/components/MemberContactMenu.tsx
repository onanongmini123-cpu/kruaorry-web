"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle, MessagesSquare, X } from "lucide-react";
import { LINE_OA_URL, MESSENGER_URL } from "@/lib/config";
import { APP_VERSION } from "@/lib/appVersion";

const CONTACT_TH = {
  dialog: "ช่องทางติดต่อแอดมิน",
  title: "ติดต่อทีมงาน",
  lead: "เลือกช่องทางที่สะดวกได้เลยค่ะ",
  version: "เวอร์ชันแอป ",
  closeMenu: "ปิดเมนูติดต่อแอดมิน",
  contact: "ติดต่อแอดมิน",
  close: "ปิด",
};

const CONTACT_EN: typeof CONTACT_TH = {
  dialog: "Ways to contact the team",
  title: "Contact the team",
  lead: "Pick whichever is easiest for you.",
  version: "App version ",
  closeMenu: "Close the contact menu",
  contact: "Contact us",
  close: "Close",
};

/** "en" on the English member area (/en/app, เว็บ 2 ภาษา); Thai stays the default. */
export function MemberContactMenu({ lang = "th" }: { lang?: "th" | "en" }) {
  const T = lang === "en" ? CONTACT_EN : CONTACT_TH;
  const [open, setOpen] = useState(false);
  const firstLinkRef = useRef<HTMLAnchorElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    firstLinkRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  return (
    <div className="kru-contact-fab">
      {open && (
        <div id="member-contact-menu" role="dialog" aria-label={T.dialog} className="kru-contact-fab__menu">
          <div>
            <strong>{T.title}</strong>
            <p>{T.lead}</p>
          </div>
          <a
            ref={firstLinkRef}
            href={LINE_OA_URL}
            target="_blank"
            rel="noopener noreferrer"
            referrerPolicy="no-referrer"
            className="kru-contact-fab__link"
          >
            <MessageCircle size={19} aria-hidden="true" />
            LINE Official Account
          </a>
          <a
            href={MESSENGER_URL}
            target="_blank"
            rel="noopener noreferrer"
            referrerPolicy="no-referrer"
            className="kru-contact-fab__link"
          >
            <MessagesSquare size={19} aria-hidden="true" />
            Messenger
          </a>
          {/* Quote this to the team so they know which build you are using. */}
          <p className="kru-contact-fab__version">{T.version}{APP_VERSION}</p>
        </div>
      )}
      <button
        ref={triggerRef}
        type="button"
        className="kru-contact-fab__trigger"
        aria-label={open ? T.closeMenu : T.contact}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls="member-contact-menu"
        onClick={() => setOpen((current) => !current)}
      >
        {open ? <X size={22} aria-hidden="true" /> : <MessageCircle size={22} aria-hidden="true" />}
        <span>{open ? T.close : T.contact}</span>
      </button>
    </div>
  );
}
