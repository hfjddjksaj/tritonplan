// Tells a student, once, what is new, a page for each piece of news: what it is, and where it is found. App decides when.
import { useEffect, useState, type ReactNode } from 'react';
import { useIsMobile } from '../hooks/useIsMobile';
import { GALLERY_NAME, PRODUCT_NAME } from '../lib/brand';
import type { NewsId } from '../lib/news';
import { BrandSwitchPicture } from './BrandSwitch';
import { Dialog } from './Dialog';
import { ArrowLeft, ArrowRight, Pages, Palette, Trident } from './icons';
import { SkinPreview } from './skins/SkinPreview';
import { useSkin } from './skins/SkinProvider';

const TITLES: Record<NewsId, string> = { skins: 'Skins are here', gallery: `The ${GALLERY_NAME} is open` };

export function News({ pages, first, initial, onClose }: {
  pages: readonly NewsId[];
  /** The page it opens at. */
  first: NewsId;
  /** The letter on the student's account button, so that the text can point at it. */
  initial: string;
  onClose: () => void;
}) {
  const [at, setAt] = useState(() => pages.indexOf(first));
  const skin = useSkin()?.skin ?? null;
  const isMobile = useIsMobile();
  const last = pages.length - 1;
  const turn = (by: number) => setAt((i) => Math.min(last, Math.max(0, i + by)));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return; // Alt and an arrow is the browser's Back
      if (e.key === 'ArrowLeft') turn(-1);
      if (e.key === 'ArrowRight') turn(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [last]);

  const id = pages[at]!;
  const page: Record<NewsId, { meta: string; picture: ReactNode; how: ReactNode }> = {
    skins: {
      meta: 'Your calendar now has a light backdrop that changes with the seasons and holidays.',
      picture: skin && <SkinPreview desktop={!isMobile} />,
      how: (
        <>
          To pick another skin or turn it off, click your account{' '}
          <span className="acctbtn__initial" aria-hidden="true">{initial}</span> at the top right, then{' '}
          <Palette size={15} /> <strong>Appearance</strong>.
        </>
      ),
    },
    gallery: {
      meta: 'Syllabi and lecture slides from past quarters, shared by students. See how a course is graded before you pick it.',
      picture: <BrandSwitchPicture />,
      how: (
        <>
          To open it, click <Trident className="brand__mark" size={16} /> {!isMobile && <strong>{PRODUCT_NAME} </strong>}at the top left, then{' '}
          <Pages size={15} /> <strong>{GALLERY_NAME}</strong>.
        </>
      ),
    },
  };
  const { meta, picture, how } = page[id];
  /** Not `disabled` at the end of the pages: the focus would be lost with it. */
  const arrow = (by: -1 | 1, icon: ReactNode) => {
    const to = pages[at + by];
    return (
      <button
        type="button"
        className="news__turn"
        aria-label={`${by > 0 ? 'Next' : 'Previous'}${to ? `: ${TITLES[to]}` : ''}`}
        aria-disabled={to ? undefined : true}
        onClick={() => turn(by)}
      >
        {icon}
      </button>
    );
  };
  return (
    <Dialog label={TITLES[id]} className="newsdlg" onClose={onClose}>
      <div className="news__page">
        {picture && <div className="news__picture">{picture}</div>}
        <div className="news__text">
          <div className="eyebrow">New</div>
          <div className="mappop__name">{TITLES[id]}</div>
          <p className="mappop__meta">{meta}</p>
          <p className="news__how">{how}</p>
        </div>
      </div>
      {last > 0 && (
        <div className="news__pages">
          {arrow(-1, <ArrowLeft size={26} />)}
          <span className="mono" aria-live="polite" aria-label={`Page ${at + 1} of ${pages.length}`}>
            {at + 1} / {pages.length}
          </span>
          {arrow(1, <ArrowRight size={26} />)}
        </div>
      )}
    </Dialog>
  );
}
