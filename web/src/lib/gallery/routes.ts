/** The gallery's addresses: what each one shows, and how it is written. */
import { courseSlug, normalizeCourse, parseQuarter } from '@triton/shared';

export type ReviewTab = 'held' | 'reports' | 'files';

/** Courses as 'MATH 20D', quarters as 'FA26'. */
export type GalleryRoute =
  | { page: 'home' }
  | { page: 'course'; course: string; /** null: the newest it has. */ quarter: string | null }
  | { page: 'file'; id: string }
  | { page: 'upload'; course: string | null }
  | { page: 'uploads' }
  | { page: 'review'; tab: ReviewTab; id: string | null };

const HOME: GalleryRoute = { page: 'home' };
const FILE_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** The id of a file as the server writes it, or null when it is none. */
export function fileId(raw: string | null | undefined): string | null {
  const id = raw?.toLowerCase() ?? '';
  return FILE_ID.test(id) ? id : null;
}

/** What is no address of ours is the first page. Any way of writing one of ours is understood; `routePath` has the proper one. */
export function parseRoute(pathname: string, search: string): GalleryRoute {
  let parts: string[];
  try {
    parts = pathname.split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return HOME; // a broken %-escape
  }
  const [, first, ...rest] = parts;
  if (first === undefined) return HOME;
  if (first === 'f') return rest.length === 1 ? fileRoute(rest[0]) : HOME;
  if (first === 'review') return reviewRoute(rest);
  if (first === 'uploads') return rest.length ? HOME : { page: 'uploads' };
  if (first === 'upload') {
    return rest.length ? HOME : { page: 'upload', course: normalizeCourse(new URLSearchParams(search).get('course') ?? '') };
  }
  const course = normalizeCourse(first);
  if (!course || rest.length > 1) return HOME;
  const quarter = rest[0]?.toUpperCase() ?? '';
  return { page: 'course', course, quarter: parseQuarter(quarter) ? quarter : null };
}

function fileRoute(raw: string | undefined): GalleryRoute {
  const id = fileId(raw);
  return id ? { page: 'file', id } : HOME;
}

function reviewRoute(rest: string[]): GalleryRoute {
  const tab = rest[0] === 'reports' || rest[0] === 'files' ? rest[0] : 'held';
  const [raw, ...more] = tab === 'held' ? rest : rest.slice(1);
  if (raw === undefined) return { page: 'review', tab, id: null };
  const id = fileId(raw);
  return id && !more.length ? { page: 'review', tab, id } : HOME;
}

/** Only for people with a confirmed UCSD account. (The review is for its owner, whoever else is at UCSD.) */
export const isForUcsd = ({ page }: GalleryRoute): boolean => page === 'file' || page === 'upload' || page === 'uploads';

export function routePath(route: GalleryRoute): string {
  switch (route.page) {
    case 'home':
      return '/gallery';
    case 'course':
      return `/gallery/${courseSlug(route.course)}${route.quarter ? `/${route.quarter}` : ''}`;
    case 'file':
      return `/gallery/f/${route.id}`;
    case 'upload':
      return `/gallery/upload${route.course ? `?course=${courseSlug(route.course)}` : ''}`;
    case 'uploads':
      return '/gallery/uploads';
    case 'review':
      return `/gallery/review${route.tab === 'held' ? '' : `/${route.tab}`}${route.id ? `/${route.id}` : ''}`;
  }
}
