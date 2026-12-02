import { describe, it, expect } from 'vitest';
import {
  slugifyExhibitionTitle,
  getExhibitionSlug,
  getExhibitionPublicPath,
  getCanonicalExhibitionUrl,
  findExhibitionBySlugOrId,
} from '../exhibitionSlug';

describe('exhibitionSlug', () => {
  const sample = [
    { id: '12345678-aaaa-bbbb-cccc-1234567890ab', title: 'Colombo Tech Expo 2026' },
    { id: 'abcdef12-1111-2222-3333-abcdef123456', title: 'Modern Design Fair!' },
  ];

  it('slugifies exhibition titles cleanly', () => {
    expect(slugifyExhibitionTitle('Colombo Tech Expo 2026')).toBe('colombo-tech-expo-2026');
    expect(slugifyExhibitionTitle('  Modern Design Fair!  ')).toBe('modern-design-fair');
  });

  it('generates canonical public path and URL', () => {
    const slug = getExhibitionSlug(sample[0]);
    expect(slug).toBe('colombo-tech-expo-2026--12345678');
    expect(getExhibitionPublicPath(sample[0])).toBe('/exhibitions/colombo-tech-expo-2026--12345678');
    expect(getCanonicalExhibitionUrl(sample[0], 'https://example.com')).toBe(
      'https://example.com/exhibitions/colombo-tech-expo-2026--12345678'
    );
  });

  it('resolves exhibitions by canonical slug, raw id, or title slug', () => {
    expect(findExhibitionBySlugOrId(sample, 'colombo-tech-expo-2026--12345678')?.id).toBe(sample[0].id);
    expect(findExhibitionBySlugOrId(sample, sample[1].id)?.id).toBe(sample[1].id);
    expect(findExhibitionBySlugOrId(sample, 'modern-design-fair')?.id).toBe(sample[1].id);
  });
});
