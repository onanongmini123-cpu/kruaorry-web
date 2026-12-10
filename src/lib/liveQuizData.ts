import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanQuestion, isRoomPin, isShareCode, questionsFromJson, type LiveQuestion, type LiveQuizSet } from "@/lib/liveQuiz";
import { isLibraryGrade, isLibrarySubject } from "@/lib/liveQuizLibrary";

/** Postgres "relation does not exist" / PostgREST "table not in schema cache" / missing function. */
function isMissingSchema(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || error.code === "PGRST202" || error.code === "42883";
}

/** Failures carry a code; the page words them in the teacher's language. */
export type LiveQuizFailure = { ok: false; missing: boolean; code: "missing" | "limit" | "failed" };
export type LiveQuizResult<T> = { ok: true; value: T } | LiveQuizFailure;

function failure(error: { code?: string; message?: string } | null, what: string): LiveQuizFailure {
  if (error) console.error(`live quiz: ${what} failed`, error.code ?? "", error.message ?? "");
  const missing = isMissingSchema(error);
  return { ok: false, missing, code: missing ? "missing" : error?.code === "54000" ? "limit" : "failed" };
}

interface SetRow {
  id: string;
  title: string;
  questions: unknown;
  updated_at: string;
  share_code?: string | null;
  subject?: string | null;
  grade?: string | null;
}

const toSet = (row: SetRow): LiveQuizSet => ({
  id: row.id,
  title: row.title,
  questions: questionsFromJson(row.questions),
  updatedAt: row.updated_at,
  shareCode: isShareCode(row.share_code) ? row.share_code : null,
  subject: isLibrarySubject(row.subject) ? row.subject : null,
  grade: isLibraryGrade(row.grade) ? row.grade : null,
});

/** Postgres "column does not exist": the share column (070) is not there yet. */
const isMissingColumn = (error: { code?: string } | null) => error?.code === "42703" || error?.code === "PGRST204";

/** Rows per request when listing sets; the site owner may have many hundreds (090: no cap for her). */
const SET_PAGE = 200;

export async function listLiveQuizSets(supabase: SupabaseClient): Promise<LiveQuizResult<LiveQuizSet[]>> {
  const page = (columns: string, from: number) => supabase
    .from("live_quiz_sets")
    .select(columns)
    .order("updated_at", { ascending: false })
    .order("id", { ascending: true })
    .range(from, from + SET_PAGE - 1);
  const all = async (columns: string) => {
    const found: unknown[] = [];
    for (let from = 0; ; from += SET_PAGE) {
      const { data, error } = await page(columns, from);
      if (error) return { data: null, error };
      const batch = (data ?? []) as unknown[];
      found.push(...batch);
      if (batch.length < SET_PAGE) return { data: found, error: null };
    }
  };
  let { data, error } = await all("id, title, questions, updated_at, share_code, subject, grade");
  // Before 071 / 070 the list still works, just without subject/grade or share links.
  if (isMissingColumn(error)) ({ data, error } = await all("id, title, questions, updated_at, share_code"));
  if (isMissingColumn(error)) ({ data, error } = await all("id, title, questions, updated_at"));
  if (error) return failure(error, "list sets");
  return { ok: true, value: ((data ?? []) as unknown as SetRow[]).map(toSet) };
}

export async function saveLiveQuizSet(
  supabase: SupabaseClient,
  input: { id: string | null; title: string; questions: readonly LiveQuestion[]; subject?: string | null; grade?: string | null },
): Promise<LiveQuizResult<LiveQuizSet>> {
  const base = { title: input.title.trim(), questions: input.questions.map(cleanQuestion) };
  const tags = {
    subject: isLibrarySubject(input.subject) ? input.subject : null,
    grade: isLibraryGrade(input.grade) ? input.grade : null,
  };
  const save = (row: Record<string, unknown>, columns: string) => input.id
    ? supabase.from("live_quiz_sets").update(row).eq("id", input.id).select(columns).single()
    : supabase.from("live_quiz_sets").insert(row).select(columns).single();
  // Subject and grade only exist from 071 on; without them the set still saves.
  const withTags = "subject" in input || "grade" in input;
  let { data, error } = withTags
    ? await save({ ...base, ...tags }, "id, title, questions, updated_at, share_code, subject, grade")
    : await save(base, "id, title, questions, updated_at, share_code, subject, grade");
  if (isMissingColumn(error)) ({ data, error } = await save(base, "id, title, questions, updated_at"));
  if (error) return failure(error, "save set");
  return { ok: true, value: toSet(data as unknown as SetRow) };
}

export async function deleteLiveQuizSet(supabase: SupabaseClient, id: string): Promise<LiveQuizResult<null>> {
  const { error } = await supabase.from("live_quiz_sets").delete().eq("id", id);
  if (error) return failure(error, "delete set");
  return { ok: true, value: null };
}

/** Turns a set's share link on (returns the code) or off (returns null). Owner only. */
export async function shareLiveQuizSet(supabase: SupabaseClient, setId: string, on: boolean): Promise<LiveQuizResult<string | null>> {
  const { data, error } = await supabase.rpc("live_quiz_share_set", { p_set_id: setId, p_on: on });
  if (error) return failure(error, "share set");
  if (on && !isShareCode(data)) return failure(null, "share set");
  return { ok: true, value: on ? (data as string) : null };
}

export interface SharedSet {
  title: string;
  questions: LiveQuestion[];
  updatedAt: string;
}

/** A set someone shared, by its link code; null when the link does not (or no longer) work. */
export async function fetchSharedLiveQuizSet(supabase: SupabaseClient, code: string): Promise<LiveQuizResult<SharedSet | null>> {
  if (!isShareCode(code)) return { ok: true, value: null };
  const { data, error } = await supabase.rpc("live_quiz_shared_set", { p_code: code });
  if (error) return failure(error, "read shared set");
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row.title !== "string") return { ok: true, value: null };
  const questions = questionsFromJson(row.questions);
  if (questions.length === 0) return { ok: true, value: null };
  return { ok: true, value: { title: row.title, questions, updatedAt: String(row.updated_at ?? "") } };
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
  if (error || !row || !isRoomPin(row.pin)) return failure(error, "open room");
  return {
    ok: true,
    value: { roomId: row.room_id, pin: row.pin, maxPlayers: Number(row.max_players), expiresAt: row.expires_at },
  };
}

/** A room for a published "เกมจากเพื่อนครู" set, without copying it (migration 074). */
export async function openLibraryLiveRoom(supabase: SupabaseClient, code: string): Promise<LiveQuizResult<OpenedRoom>> {
  const { data, error } = await supabase.rpc("live_quiz_open_library_room", { p_code: code });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row || !isRoomPin(row.pin)) return failure(error, "open library room");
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
