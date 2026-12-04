"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Backpack } from "lucide-react";
import { HomeworkForm } from "@/components/live/HomeworkForm";
import { Button } from "@/components/ui";
import { homeworkText } from "@/lib/liveQuizHomeworkText";
import { createClient } from "@/lib/supabase/client";

/** "สั่งเป็นการบ้าน" on a library set page: any signed-in member, no copy needed. */
export function LibraryHomework({ code, title, authenticated }: { code: string; title: string; authenticated: boolean }) {
  const t = homeworkText("th");
  const supabase = useMemo(() => createClient(), []);
  const [open, setOpen] = useState(false);
  return (
    <section className="kru-fg-box kru-fg-hw" aria-labelledby="lib-hw-title">
      <h2 id="lib-hw-title"><Backpack size={20} aria-hidden="true" /> {t.assignTitle}</h2>
      <p className="kru-fg-sub">{t.libraryNote}</p>
      {!authenticated ? (
        <div>
          <Link className="kru-btn kru-btn--primary" href={`/login?next=${encodeURIComponent(`/games/${code}`)}`}>{t.needSignin}</Link>
        </div>
      ) : open ? (
        <HomeworkForm supabase={supabase} source={{ libraryCode: code }} title={title} lang="th" />
      ) : (
        <div>
          <Button icon={Backpack} onClick={() => setOpen(true)}>{t.assignTitle}</Button>
        </div>
      )}
    </section>
  );
}
