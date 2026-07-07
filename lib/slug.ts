/**
 * Slug generation. `generateUniqueSlug` takes an `isTaken` predicate rather than querying a
 * database itself, so this stays a pure utility with no business/persistence logic — the
 * Event-creation code (Milestone 3's `SlugService`) supplies the actual uniqueness check.
 *
 * `isTaken` may return a `Promise<boolean>` — a real uniqueness check reads the database (see
 * `SlugService.isTaken`), which is inherently async. The function is `async` throughout for
 * exactly that reason; a synchronous predicate (as used in this file's own tests) still works
 * fine since `await` on a plain `boolean` resolves immediately.
 */

export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function generateUniqueSlug(
  base: string,
  isTaken: (candidate: string) => boolean | Promise<boolean>,
  maxAttempts = 50
): Promise<string> {
  const baseSlug = slugify(base) || "event";
  if (!(await isTaken(baseSlug))) return baseSlug;

  for (let attempt = 2; attempt <= maxAttempts; attempt += 1) {
    const candidate = `${baseSlug}-${attempt}`;
    if (!(await isTaken(candidate))) return candidate;
  }

  throw new Error(`Could not generate a unique slug for "${base}" after ${maxAttempts} attempts`);
}
