"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Pencil, Play, Plus, Sparkles, Trash2, Zap } from "lucide-react";
import { PublicTopBar } from "@/components/PublicTopBar";
import { Button } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { fetchEntitlementsResult } from "@/lib/data";
import { entitlementLimit } from "@/lib/entitlement";
import { FALLBACK_MAX_PLAYERS, LIVE_QUIZ_FEATURE_ID, SAMPLE_SET, type LiveQuizSet } from "@/lib/liveQuiz";
import { deleteLiveQuizSet, listLiveQuizSets, saveLiveQuizSet } from "@/lib/liveQuizData";
import { LiveQuizEditor, draftFromSet, type LiveQuizDraft } from "./LiveQuizEditor";
import { LiveQuizHost } from "./LiveQuizHost";
import "./live.css";

export const dynamic = "force-dynamic";

type Screen =
  | { kind: "list" }
  | { kind: "edit"; draft: LiveQuizDraft }
  | { kind: "game"; set: LiveQuizSet; round: number };

const dateFormat = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "2-digit" });

export default function LiveQuizPage() {
  const supabase = useMemo(() => createClient(), []);
  const [status, setStatus] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [sets, setSets] = useState<LiveQuizSet[]>([]);
  const [maxPlayers, setMaxPlayers] = useState<number>(FALLBACK_MAX_PLAYERS);
  const [screen, setScreen] = useState<Screen>({ kind: "list" });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    void Promise.all([listLiveQuizSets(supabase), fetchEntitlementsResult(supabase)]).then(([list, entitlements]) => {
      if (!active) return;
      const limit = entitlementLimit(entitlements.entitlements, LIVE_QUIZ_FEATURE_ID);
      if (limit !== null) setMaxPlayers(limit);
      if (!list.ok) {
        setStatus(list.missing ? "missing" : "error");
        return;
      }
      setSets(list.value);
      setStatus("ready");
    });
    return () => { active = false; };
  }, [supabase, reloadKey]);

  const addSample = async () => {
    setBusyId("sample");
    const result = await saveLiveQuizSet(supabase, { id: null, title: SAMPLE_SET.title, questions: SAMPLE_SET.questions });
    setBusyId(null);
    if (!result.ok) {
      setNotice(result.message);
      return;
    }
    setSets((current) => [result.value, ...current]);
  };

  const remove = async (id: string) => {
    setBusyId(id);
    const result = await deleteLiveQuizSet(supabase, id);
    setBusyId(null);
    setConfirmDelete(null);
    if (!result.ok) {
      setNotice(result.message);
      return;
    }
    setSets((current) => current.filter((set) => set.id !== id));
  };

  if (screen.kind === "game") {
    return (
      <main className="kru-live kru-live--game">
        <LiveQuizHost
          key={screen.round}
          supabase={supabase}
          set={screen.set}
          onExit={() => setScreen({ kind: "list" })}
          onPlayAgain={() => setScreen({ kind: "game", set: screen.set, round: screen.round + 1 })}
        />
      </main>
    );
  }

  return (
    <>
      <PublicTopBar actionHref="/" actionLabel="หน้าแรก" />
      <main className="kru-live">
        {screen.kind === "edit" ? (
          <LiveQuizEditor
            supabase={supabase}
            initial={screen.draft}
            onCancel={() => setScreen({ kind: "list" })}
            onSaved={(saved) => {
              setSets((current) => [saved, ...current.filter((set) => set.id !== saved.id)]);
              setScreen({ kind: "list" });
            }}
          />
        ) : (
          <section className="kru-live-home" aria-labelledby="live-home-title">
            <div className="kru-live-hero">
              <span className="kru-live-hero__icon" aria-hidden="true"><Zap size={28} /></span>
              <div>
                <h1 id="live-home-title">เกมแข่งสดทั้งห้อง</h1>
                <p>ครูเปิดคำถามบนจอ นักเรียนตอบจากมือถือ คะแนนขึ้นทันที · นักเรียนไม่ต้องสมัคร แค่ใส่รหัสห้องที่ <b>kruaorry.com/play</b></p>
                <p className="kru-live-hint">
                  บัญชีของคุณครูเล่นได้ <b>{maxPlayers} คน</b> ต่อห้อง
                  {maxPlayers <= FALLBACK_MAX_PLAYERS && <> · <Link href="/membership">สมาชิก Teacher เล่นได้ 60 คน</Link></>}
                </p>
              </div>
            </div>

            {notice && <p className="kru-live-error" role="alert">{notice}</p>}

            {status === "loading" && <p role="status" className="kru-live-hint">กำลังโหลดชุดคำถาม…</p>}
            {status === "missing" && <p className="kru-live-error">ระบบเกมแข่งสดยังไม่เปิดใช้งาน กลับมาลองใหม่เร็ว ๆ นี้นะคะ</p>}
            {status === "error" && (
              <p className="kru-live-error">
                โหลดชุดคำถามไม่สำเร็จ <button type="button" className="kru-live-link" onClick={() => { setStatus("loading"); setReloadKey((key) => key + 1); }}>ลองอีกครั้ง</button>
              </p>
            )}

            {status === "ready" && (
              <>
                <div className="kru-live-home__actions">
                  <Button icon={Plus} onClick={() => setScreen({ kind: "edit", draft: draftFromSet(null) })}>สร้างชุดคำถามใหม่</Button>
                  {sets.length === 0 && (
                    <Button variant="secondary" icon={Sparkles} onClick={addSample} loading={busyId === "sample"}>ลองชุดตัวอย่าง</Button>
                  )}
                </div>

                {sets.length === 0 ? (
                  <p className="kru-live-empty">ยังไม่มีชุดคำถาม เริ่มจาก &quot;ลองชุดตัวอย่าง&quot; เพื่อทดลองเล่นกับมือถือของคุณครูเองก่อนก็ได้ค่ะ</p>
                ) : (
                  <ul className="kru-live-sets">
                    {sets.map((set) => (
                      <li key={set.id} className="kru-live-set">
                        <div className="kru-live-set__info">
                          <h2>{set.title}</h2>
                          <p>{set.questions.length} ข้อ · แก้ไข {dateFormat.format(new Date(set.updatedAt))}</p>
                        </div>
                        <div className="kru-live-set__actions">
                          <Button icon={Play} onClick={() => setScreen({ kind: "game", set, round: 0 })} disabled={set.questions.length === 0}>
                            เริ่มเกม
                          </Button>
                          <Button variant="secondary" icon={Pencil} onClick={() => setScreen({ kind: "edit", draft: draftFromSet(set) })}>
                            แก้ไข
                          </Button>
                          {confirmDelete === set.id ? (
                            <span className="kru-live-confirm">
                              ลบแน่ใจไหม?
                              <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(null)}>ไม่ลบ</Button>
                              <Button variant="secondary" size="sm" icon={Trash2} onClick={() => remove(set.id)} loading={busyId === set.id}>ลบ</Button>
                            </span>
                          ) : (
                            <button type="button" className="kru-live-icon kru-live-icon--danger" onClick={() => setConfirmDelete(set.id)} aria-label={`ลบชุด ${set.title}`}>
                              <Trash2 size={18} />
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                <details className="kru-live-howto">
                  <summary>วิธีเล่นในห้องเรียน</summary>
                  <ol>
                    <li>กด <b>เริ่มเกม</b> ที่ชุดคำถาม แล้วเปิดหน้าจอนี้บนโปรเจกเตอร์ (กดปุ่มเต็มจอได้)</li>
                    <li>นักเรียนเปิด <b>kruaorry.com/play</b> บนมือถือ หรือสแกน QR แล้วใส่รหัสห้อง 6 หลัก + ชื่อเล่น</li>
                    <li>ครบแล้วกด <b>เริ่มเกม</b> · ตอบถูกและเร็วได้คะแนนมาก (500-1,000 ต่อข้อ)</li>
                    <li>จบเกมดูโพเดียม และดาวน์โหลดผลไปเปิดใน Excel ได้</li>
                  </ol>
                </details>
              </>
            )}
          </section>
        )}
      </main>
    </>
  );
}
