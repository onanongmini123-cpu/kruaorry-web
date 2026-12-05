/**
 * English text of a resource (migration 085; ครูเลือก 5 ธ.ค. 2569: เว็บ 2 ภาษา, Claude แปล ครูตรวจ).
 * A resource has English only when it has an English title; the other fields are filled
 * where they exist and otherwise fall back to the Thai text on English pages.
 * Thai pages never read any of this.
 */
export interface ResourceEnglish {
  title: string;
  meta: string | null;
  description: string | null;
  category: string | null;
  tags: string[];
}

/** The five catalogue columns that 085 adds, for a select that is tried before the older ones. */
export const RESOURCE_ENGLISH_COLUMNS = "title_en, meta_en, description_en, category_en, tags_en";

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);

export function parseResourceEnglish(row: Record<string, unknown>): ResourceEnglish | null {
  const title = text(row.title_en);
  if (!title) return null;
  const tags = Array.isArray(row.tags_en)
    ? [...new Set(row.tags_en.filter((tag): tag is string => typeof tag === "string").map((tag) => tag.trim()).filter(Boolean))]
    : [];
  return { title, meta: text(row.meta_en), description: text(row.description_en), category: text(row.category_en), tags };
}

/** True when a failed select only failed because the database has no 085 columns yet. */
export function isMissingEnglishColumns(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  return (code === "42703" || code === "PGRST204" || code === "PGRST200")
    && typeof message === "string" && /(title|meta|description|category|tags)_en/i.test(message);
}

type LocalizableResource = {
  title: string;
  meta: string;
  description: string | null;
  category: string | null;
  tags: string[];
  english?: ResourceEnglish | null;
};

/**
 * The resource as an English page shows it: the English text where there is some, the Thai
 * text where there is none (`inThai` says so, for an "In Thai" label). Thai pages show the
 * resource as it is.
 */
export function inEnglish<T extends LocalizableResource>(resource: T): T & { inThai: boolean } {
  const english = resource.english;
  if (!english) return { ...resource, inThai: true };
  return {
    ...resource,
    title: english.title,
    meta: english.meta ?? resource.meta,
    description: (english.description ?? resource.description) as T["description"],
    category: (english.category ?? resource.category) as T["category"],
    tags: english.tags.length > 0 ? english.tags : resource.tags,
    inThai: false,
  };
}
