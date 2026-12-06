/**
 * A resource's title, description, category and tags are written by teachers, in Thai. The English
 * pages (เว็บ 2 ภาษา) show them as written, marked "Content in Thai", and never machine-translate
 * them or save a translation over them. A later step (its own PR, with a database change) can give a
 * resource English text; this is the one place that will then decide what is still shown in Thai.
 */
export function forEnglishPage<T extends object>(resource: T): T & { inThai: boolean } {
  return { ...resource, inThai: true };
}
