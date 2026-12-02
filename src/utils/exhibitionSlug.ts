import type { Exhibition } from '../lib/supabase';

/**
 * Converts an exhibition title into a URL-safe lowercase slug.
 */
export function slugifyExhibitionTitle(title: string): string {
  const base = (title || 'exhibition')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'exhibition';
}

/**
 * Generates a deterministic, human-readable canonical slug for an exhibition
 * without requiring schema changes (e.g. `tech-expo-2026--a1b2c3d4`).
 */
export function getExhibitionSlug(ex: Pick<Exhibition, 'id' | 'title'> & { slug?: string | null }): string {
  if (ex.slug && ex.slug.trim()) {
    return ex.slug.trim();
  }
  const titlePart = slugifyExhibitionTitle(ex.title);
  const shortId = ex.id.slice(0, 8);
  return `${titlePart}--${shortId}`;
}

/**
 * Builds the canonical public path `/exhibitions/{slug}` for an exhibition.
 */
export function getExhibitionPublicPath(ex: Pick<Exhibition, 'id' | 'title'> & { slug?: string | null }): string {
  return `/exhibitions/${getExhibitionSlug(ex)}`;
}

/**
 * Builds the canonical full public URL for QR encoding and sharing.
 */
export function getCanonicalExhibitionUrl(
  ex: Pick<Exhibition, 'id' | 'title'> & { slug?: string | null },
  origin?: string
): string {
  const base =
    origin ??
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://exflow.app');
  return `${base}${getExhibitionPublicPath(ex)}`;
}

/**
 * Matches a route `:slug` (or raw UUID `id`) against a list of exhibitions.
 */
export function findExhibitionBySlugOrId<T extends Pick<Exhibition, 'id' | 'title'> & { slug?: string | null }>(
  exhibitions: T[],
  slugOrId: string
): T | undefined {
  if (!slugOrId) return undefined;
  const trimmed = slugOrId.trim();

  // 1. Exact ID match
  const byId = exhibitions.find((ex) => ex.id === trimmed);
  if (byId) return byId;

  // 2. Exact stored slug match
  const bySlug = exhibitions.find((ex) => ex.slug && ex.slug.trim() === trimmed);
  if (bySlug) return bySlug;

  // 3. Canonical `<title-slug>--<shortId>` match
  const sepIdx = trimmed.lastIndexOf('--');
  if (sepIdx !== -1) {
    const shortId = trimmed.slice(sepIdx + 2);
    const byShortId = exhibitions.find((ex) => ex.id.startsWith(shortId));
    if (byShortId) return byShortId;
  }

  // 4. Fallback title-slug match
  return exhibitions.find((ex) => slugifyExhibitionTitle(ex.title) === trimmed);
}
