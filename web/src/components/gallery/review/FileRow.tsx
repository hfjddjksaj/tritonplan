/** A row in one of the owner's lists: which file it is, and why it is in the list. */
import { useEffect, useRef } from 'react';
import { quarterLabel, type GalleryKind } from '@triton/shared';
import { fileName } from '../../../lib/gallery/copy';
import { GalleryLink } from '../../../lib/gallery/nav';
import type { GalleryRoute } from '../../../lib/gallery/routes';
import { Page, Slide } from '../icons';

export function FileRow({ file, to, open, why, calm = false }: {
  file: { course: string; quarter: string; kind: GalleryKind; title: string | null };
  to: GalleryRoute;
  open: boolean;
  why: string;
  /** It is nothing that waits to be done. */
  calm?: boolean;
}): JSX.Element {
  const row = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (open) row.current!.scrollIntoView({ block: 'nearest' });
  }, [open]);
  return (
    <li ref={row}>
      <GalleryLink to={to} className="gal-item" aria-current={open || undefined}>
        <span className="gal-file__icon">{file.kind === 'syllabus' ? <Page size={16} /> : <Slide size={17} />}</span>
        <div className="gal-up__main">
          <p className="gal-up__title">{fileName(file)}</p>
          <p className="gal-up__meta">{file.course}, {quarterLabel(file.quarter)}</p>
          <p className={`gal-item__why${calm ? ' gal-item__why--calm' : ''}`}>{why}</p>
        </div>
      </GalleryLink>
    </li>
  );
}
