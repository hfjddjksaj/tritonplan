/**
 * The heading of a course's page: the course, and the quarter one looks at. The quarter opens the album, where every
 * quarter the course has files for lies as a small picture of its season.
 */
import { startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { quarterLabel } from '@triton/shared';
import { useClickAway } from '../../hooks/useClickAway';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { go, PageHeading } from '../../lib/gallery/nav';
import { schoolYears, seasonName, seasonOfQuarter } from '../../lib/gallery/quarters';
import { routePath, type GalleryRoute } from '../../lib/gallery/routes';
import { ChevronDown } from '../icons';
import { Pic } from '../skins/drawing';
import { YearGrid } from './YearGrid';

/** The pictures bring all four seasons along, so they come when somebody is about to open the album. */
const loadArt = () => import('../../lib/skins/art/quarter-pic');
type Draw = Awaited<ReturnType<typeof loadArt>>['quarterPic'];
/** Once it has come, the album opens with its pictures. */
let arrived: Draw | null = null;

function useArt(): Draw | null {
  const [draw, setDraw] = useState(() => arrived);
  useEffect(() => {
    if (draw) return;
    let live = true;
    loadArt().then(({ quarterPic }) => {
      arrived = quarterPic;
      // Sixty pictures take a slow phone a while. Meanwhile the names can be read and pressed.
      if (live) startTransition(() => setDraw(() => quarterPic));
    }, () => {}); // the names do without
    return () => { live = false; };
  }, [draw]);
  return draw;
}

function Picture({ code, draw }: { code: string; draw: Draw | null }) {
  const px = useMemo(() => draw?.(code), [draw, code]);
  return <span className="gal-album__pic">{px && <Pic px={px} style={{ width: '100%', height: 'auto' }} />}</span>;
}

/** `quarter` null: it is not known which one, and the heading is the course alone. `ready`: as in PageHeading. */
export function Album({ course, quarter, quarters, ready }: {
  course: string;
  quarter: string | null;
  quarters: readonly string[];
  ready: boolean;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const table = useMemo(() => schoolYears(quarters), [quarters]);
  // Even with a single quarter in it: without the arrow nobody would guess that the quarter can be pressed.
  const some = quarters.length > 0;
  /** The focus to the heading. */
  const back = () => (button.current ?? box.current?.querySelector('h1'))?.focus({ preventScroll: true });
  const close = () => {
    setOpen(false);
    back();
    // After a press elsewhere the browser gives it to what was pressed, or, where that is nothing, to nobody.
    setTimeout(() => {
      if (document.activeElement === document.body) back();
    });
  };
  useClickAway(open, box, close);
  useEscapeKey(close, open);
  // Another quarter is on screen, by Back or because this one is gone; or there is nothing left to choose.
  useLayoutEffect(() => {
    if (!open) return;
    setOpen(false);
    back();
  }, [course, quarter, some]);

  const at = (code: string): GalleryRoute => ({ page: 'course', course, quarter: code });
  const words = (
    <>
      {course}
      {quarter && (
        <>
          {' '}
          <span className="gal-when__quarter" style={{ color: `var(--season-${seasonOfQuarter(quarter)})` }}>
            {quarterLabel(quarter)}
            {some && <ChevronDown size={20} strokeWidth={2.4} />}
          </span>
        </>
      )}
    </>
  );
  return (
    <div
      ref={box}
      className="gal-when"
      onMouseDown={(e) => {
        // The heading is as wide as the page: beside its words is elsewhere as well.
        if (open && !(e.target as Element).closest('button, .gal-album')) close();
      }}
      onBlur={(e) => {
        // Tab has led out of it, to something it may lie on.
        if (e.relatedTarget && !box.current!.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <PageHeading ready={ready} className="gal-title">
        {quarter && some ? (
          <button
            ref={button}
            type="button"
            className="gal-when__line"
            aria-haspopup="dialog"
            aria-expanded={open}
            onPointerEnter={() => void loadArt().catch(() => {})}
            onClick={() => setOpen(!open)}
          >
            {words}
          </button>
        ) : (
          <span className="gal-when__line">{words}</span>
        )}
      </PageHeading>
      {open && (
        <div className="gal-album" role="dialog" aria-label={`Quarters of ${course}`}>
          <Quarters
            table={table}
            current={quarter}
            href={(code) => routePath(at(code))}
            onPick={(code) => {
              go(at(code));
              close();
            }}
          />
        </div>
      )}
    </div>
  );
}

function Quarters(props: Omit<Parameters<typeof YearGrid>[0], 'cell'>) {
  const draw = useArt();
  return <YearGrid {...props} cell={(code) => <><Picture code={code} draw={draw} />{seasonName(code)}</>} />;
}
