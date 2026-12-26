import { describe, expect, it } from 'vitest';
import { parseRoute, routePath, type GalleryRoute } from './routes';

const ID = '0b0e1a52-7c1f-4d7e-9a55-3f1f6d1c2b3a';
/** An address as the browser gives it: the path and the query apart. */
const at = (address: string): GalleryRoute => {
  const { pathname, search } = new URL(address, 'https://tritonplan.cn');
  return parseRoute(pathname, search);
};

describe('the addresses of the gallery', () => {
  it.each<[string, GalleryRoute]>([
    ['/gallery', { page: 'home' }],
    ['/gallery/MATH-20D', { page: 'course', course: 'MATH 20D', quarter: null }],
    ['/gallery/MATH-20D/FA26', { page: 'course', course: 'MATH 20D', quarter: 'FA26' }],
    [`/gallery/f/${ID}`, { page: 'file', id: ID }],
    ['/gallery/upload', { page: 'upload', course: null }],
    ['/gallery/upload?course=MATH-20D', { page: 'upload', course: 'MATH 20D' }],
    ['/gallery/uploads', { page: 'uploads' }],
    ['/gallery/review', { page: 'review', tab: 'held', id: null }],
    ['/gallery/review/reports', { page: 'review', tab: 'reports', id: null }],
    ['/gallery/review/files', { page: 'review', tab: 'files', id: null }],
    [`/gallery/review/${ID}`, { page: 'review', tab: 'held', id: ID }],
    [`/gallery/review/reports/${ID}`, { page: 'review', tab: 'reports', id: ID }],
    [`/gallery/review/files/${ID}`, { page: 'review', tab: 'files', id: ID }],
  ])('%s, both ways', (address, route) => {
    expect(at(address)).toEqual(route);
    expect(routePath(route)).toBe(address);
  });

  it.each<[string, string]>([
    ['/gallery/', '/gallery'],
    ['/gallery/math-020d/fa26', '/gallery/MATH-20D/FA26'],
    ['/gallery/MATH%2020D/', '/gallery/MATH-20D'],
    ['/gallery/MATH-20D/XX99', '/gallery/MATH-20D'],
    ['/gallery/upload?course=math-20d', '/gallery/upload?course=MATH-20D'],
    ['/gallery/upload?course=nonsense', '/gallery/upload'],
    [`/gallery/review/${ID}/`, `/gallery/review/${ID}`],
    [`/gallery/f/${ID.toUpperCase()}`, `/gallery/f/${ID}`],
  ])('%s is %s', (address, proper) => {
    expect(routePath(at(address))).toBe(proper);
  });

  it.each([
    '/gallery/a/b/c', '/gallery/nonsense', '/gallery/MATH-20D/FA26/more', '/gallery/%E0%A4%A', '/gallery/MATH%2F20D',
    '/gallery/f', '/gallery/f/nonsense', `/gallery/f/${ID}/2`,
    '/gallery/upload/MATH-20D', '/gallery/uploads/1',
    '/gallery/review/nonsense', '/gallery/review/reports/nonsense', `/gallery/review/${ID}/${ID}`,
  ])('%s is no address of ours: the first page', (address) => {
    expect(at(address)).toEqual({ page: 'home' });
  });
});
