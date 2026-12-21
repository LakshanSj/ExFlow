export interface EventMeta {
  price?: string;
  offers?: string;
  imageUrl?: string;
}

/**
 * Extracts clean user description, ticket/entrance price, promotional offers,
 * and optional event image URL from the stored raw description string without
 * requiring database schema changes.
 */
export function parseEventDescription(rawDescription: string | null | undefined): {
  description: string;
  price: string;
  offers: string;
  imageUrl: string;
} {
  if (!rawDescription) {
    return { description: '', price: '', offers: '', imageUrl: '' };
  }
  const metaMatch = rawDescription.match(/<!--EVENT_META:([\s\S]*?)-->/);
  let price = '';
  let offers = '';
  let imageUrl = '';
  let description = rawDescription;
  if (metaMatch) {
    try {
      const parsed = JSON.parse(metaMatch[1]);
      price = parsed.price || '';
      offers = parsed.offers || '';
      imageUrl = parsed.imageUrl || '';
      description = rawDescription.replace(/<!--EVENT_META:[\s\S]*?-->/, '').trim();
    } catch {
      // ignore parse error and retain raw description
    }
  }
  return { description, price, offers, imageUrl };
}

/**
 * Encodes clean user description along with price, promotional offers, and
 * optional event image URL into a single text payload safely for Supabase.
 */
export function formatEventDescription(
  description: string,
  price?: string,
  offers?: string,
  imageUrl?: string
): string {
  const p = (price || '').trim();
  const o = (offers || '').trim();
  const img = (imageUrl || '').trim();
  const d = (description || '').trim();
  if (!p && !o && !img) {
    return d;
  }
  const meta: EventMeta = {
    ...(p ? { price: p } : {}),
    ...(o ? { offers: o } : {}),
    ...(img ? { imageUrl: img } : {}),
  };
  return `${d}\n\n<!--EVENT_META:${JSON.stringify(meta)}-->`.trim();
}
