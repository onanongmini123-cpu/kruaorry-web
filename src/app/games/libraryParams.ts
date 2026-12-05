import { isLibraryGrade, isLibrarySubject, type LibraryGrade, type LibrarySubject } from "@/lib/liveQuizLibrary";
import { libraryHomePath } from "@/lib/libraryShare";
import type { LiveLang } from "@/lib/liveQuizText";

export const LIBRARY_PAGE_SIZE = 24;

export interface LibraryParams {
  q: string;
  subject: LibrarySubject | null;
  grade: LibraryGrade | null;
  sort: "new" | "popular";
  page: number;
}

type Raw = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

export function readLibraryParams(raw: Raw): LibraryParams {
  const q = first(raw.q).trim().slice(0, 60);
  const subject = first(raw.subject);
  const grade = first(raw.grade);
  const page = Number.parseInt(first(raw.page), 10);
  return {
    q,
    subject: isLibrarySubject(subject) ? subject : null,
    grade: isLibraryGrade(grade) ? grade : null,
    sort: first(raw.sort) === "popular" ? "popular" : "new",
    page: Number.isFinite(page) && page >= 1 && page <= 400 ? page : 1,
  };
}

/** True when the visitor searched, filtered or asked for the full list. */
export function isBrowsing(raw: Raw): boolean {
  return ["q", "subject", "grade", "sort", "page"].some((key) => first(raw[key]) !== "");
}

export function libraryHref(params: Partial<LibraryParams>, lang: LiveLang = "th"): string {
  const query = new URLSearchParams();
  if (params.q) query.set("q", params.q);
  if (params.subject) query.set("subject", params.subject);
  if (params.grade) query.set("grade", params.grade);
  if (params.sort === "popular") query.set("sort", "popular");
  else if (params.sort === "new" && !params.q && !params.subject && !params.grade) query.set("sort", "new");
  if (params.page && params.page > 1) query.set("page", String(params.page));
  const text = query.toString();
  const home = libraryHomePath(lang);
  return text ? `${home}?${text}` : home;
}

export function compactCount(value: number): string {
  if (value >= 10000) return `${Math.round(value / 1000)}k`;
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(value);
}
