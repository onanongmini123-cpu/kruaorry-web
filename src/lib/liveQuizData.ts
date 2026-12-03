import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanQuestion, isRoomPin, questionsFromJson, type LiveQuestion, type LiveQuizSet } from "@/lib/liveQuiz";

/** Postgres "relation does not exist" / PostgREST "table not in schema cache" / missing function. */
function isMissingSchema(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || error.code === "PGRST202" || error.code === "42883";
}

export type LiveQuizResult<T> = { ok: true; value: T } | { ok: false; missing: boolean; message: string };

function failure(error: { code?: string; message?: string } | null, message: string): { ok: false; missing: boolean; message: string } {
  if (error) console.error(`live quiz: ${message}`, error.code ?? "", error.message ?? "");
  return { ok: false, missing: isMissingSchema(error), message };
}

interface SetRow {
  id: string;
  title: string;
  questions: unknown;
  updated_at: string;
}

const toSet = (row: SetRow): LiveQuizSet => ({
  id: row.id,
  title: row.title,
  questions: questionsFromJson(row.questions),
  updatedAt: row.updated_at,
});

export async function listLiveQuizSets(supabase: SupabaseClient): Promise<LiveQuizResult<LiveQuizSet[]>> {
  const { data, error } = await supabase
    .from("live_quiz_sets")
    .select("id, title, questions, updated_at")
    .order("updated_at", { ascending: false })
    .limit(200);
  if (error) return failure(error, "โหลดชุดคำถามไม่สำเร็จ");
  return { ok: true, value: ((data ?? []) as SetRow[]).map(toSet) };
}

export async function saveLiveQuizSet(
  supabase: SupabaseClient,
  input: { id: string | null; title: string; questions: readonly LiveQuestion[] },
): Promise<LiveQuizResult<LiveQuizSet>> {
  const row = { title: input.title.trim(), questions: input.questions.map(cleanQuestion) };
  const query = input.id
    ? supabase.from("live_quiz_sets").update(row).eq("id", input.id).select("id, title, questions, updated_at").single()
    : supabase.from("live_quiz_sets").insert(row).select("id, title, questions, updated_at").single();
  const { data, error } = await query;
  if (error) {
    if (error.code === "54000") return failure(error, "บันทึกได้สูงสุด 200 ชุด ลบชุดเก่าก่อนนะคะ");
    return failure(error, "บันทึกไม่สำเร็จ ลองอีกครั้งนะคะ");
  }
  return { ok: true, value: toSet(data as SetRow) };
}

export async function deleteLiveQuizSet(supabase: SupabaseClient, id: string): Promise<LiveQuizResult<null>> {
  const { error } = await supabase.from("live_quiz_sets").delete().eq("id", id);
  if (error) return failure(error, "ลบไม่สำเร็จ ลองอีกครั้งนะคะ");
  return { ok: true, value: null };
}

export interface OpenedRoom {
  roomId: string;
  pin: string;
  maxPlayers: number;
  expiresAt: string;
}

export async function openLiveQuizRoom(supabase: SupabaseClient, setId: string): Promise<LiveQuizResult<OpenedRoom>> {
  const { data, error } = await supabase.rpc("live_quiz_open_room", { p_set_id: setId });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row || !isRoomPin(row.pin)) return failure(error, "เปิดห้องไม่สำเร็จ ลองอีกครั้งนะคะ");
  return {
    ok: true,
    value: { roomId: row.room_id, pin: row.pin, maxPlayers: Number(row.max_players), expiresAt: row.expires_at },
  };
}

export async function closeLiveQuizRoom(supabase: SupabaseClient, roomId: string, playerCount: number): Promise<void> {
  const { error } = await supabase.rpc("live_quiz_close_room", { p_room_id: roomId, p_player_count: playerCount });
  if (error) console.error("live quiz: close room failed", error.code ?? "", error.message ?? "");
}

/** null when the check itself failed (network); the phone then tries to join anyway. */
export async function isLiveQuizRoomOpen(supabase: SupabaseClient, pin: string): Promise<boolean | null> {
  if (!isRoomPin(pin)) return false;
  const { data, error } = await supabase.rpc("live_quiz_room_is_open", { p_pin: pin });
  if (error) {
    console.error("live quiz: room check failed", error.code ?? "", error.message ?? "");
    return null;
  }
  return data === true;
}
