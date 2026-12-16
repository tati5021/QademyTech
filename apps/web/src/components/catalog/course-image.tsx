import { LanguageThumb } from './language-thumb';

/** A course's picture: the thumbnail its instructor uploaded (FR-INS-005), or the drawn one. The title is always beside it. */
export function CourseImage({ thumbnailUrl, subcategory, level }: { thumbnailUrl?: string | null; subcategory?: string; level?: number }) {
  if (!thumbnailUrl) return <LanguageThumb subcategory={subcategory} level={level} />;
  // eslint-disable-next-line @next/next/no-img-element -- already sized, cropped and compressed by the API
  return <img src={thumbnailUrl} alt="" width={1280} height={720} className="block size-full object-cover" />;
}
