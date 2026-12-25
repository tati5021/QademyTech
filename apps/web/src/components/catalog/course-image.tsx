import Image from 'next/image';
import { LanguageThumb } from './language-thumb';

/**
 * A course's picture: the thumbnail its instructor uploaded (FR-INS-005), or the drawn one. The title is always beside it.
 * An uploaded one is sent about as big as it shows (`sizes`) and once it is near the screen; `first` is for a picture that
 * shows as soon as the page opens (NFR-007).
 */
export function CourseImage({
  thumbnailUrl,
  subcategory,
  level,
  first = false,
  sizes = '(min-width: 1280px) 300px, (min-width: 640px) 50vw, 100vw',
}: {
  thumbnailUrl?: string | null;
  subcategory?: string;
  level?: number;
  first?: boolean;
  sizes?: string;
}) {
  if (!thumbnailUrl) return <LanguageThumb subcategory={subcategory} level={level} />;
  return (
    <Image
      src={thumbnailUrl}
      alt=""
      width={1280}
      height={720}
      sizes={sizes}
      loading={first ? 'eager' : 'lazy'}
      fetchPriority={first ? 'high' : 'auto'}
      className="block size-full object-cover"
    />
  );
}
