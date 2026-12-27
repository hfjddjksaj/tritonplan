/**
 * The pages of a file, one below the other, in whatever box scrolls around them. Every page has its place from the start,
 * so nothing moves when its image comes; only those near the view have one. What lies over the top of the box while it
 * scrolls is told by its `scroll-padding-top`, by which the browser's own Page Down goes as well.
 */
import {
  memo, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type Ref, type RefObject,
  type SyntheticEvent,
} from 'react';
import { useIsMobile } from '../../hooks/useIsMobile';
import { tooManyPages } from '../../lib/gallery/copy';
import type { FileView } from '../../lib/gallery/file';
import { scrollerOf } from '../../lib/gallery/nav';
import { layoutPages, pagesInView } from '../../lib/gallery/page-layout';
import { AROUND, createPageLoader, type PageLoader, type Stopped } from '../../lib/gallery/page-loader';
import { EDGE, nextLevel, pageWidth, percentOf, shapeOf, type Zoom } from '../../lib/gallery/zoom';
import { Message } from '../Field';

/** The view has to stay on the same pages for this long before they are asked for: those that fly by never are. */
const REST_MS = 100;
/** With Ctrl held, the wheel has to turn this far for the next level: a notch of a mouse, a short pinch on a trackpad. */
const TURN = 50;
/** Pages fly by when there are so many of them in so short a time. It is said which one is there, until this long after. */
const FLYING = { pages: 3, ms: 300, after: 900 };

/** The shortest that the scrollbar's thumb gets: gallery.css. */
const THUMB = 56;

const START = { first: 1, last: 1, current: 1 };
const never = () => () => {};
const refuse = (e: SyntheticEvent) => e.preventDefault();

export const Pages = memo(function Pages({ file, zoom = 'auto', withheld = false, onZoom, onPercent, onCurrent, onStopped, jump }: {
  file: FileView;
  /** On a phone they are as wide as the screen, and the browser has its own way to enlarge them. */
  zoom?: Zoom;
  /** Another level has been asked for over the pages: Ctrl and the wheel, or a pinch on a trackpad. */
  onZoom?: (zoom: Zoom) => void;
  /** What `zoom` comes to. */
  onPercent?: (percent: number) => void;
  /** No page is asked for. Grey shapes stand for those that do not come by themselves. */
  withheld?: boolean;
  /** The page one is at, from the moment that all of them have their places. */
  onCurrent?: (n: number) => void;
  /** No more pages come. `goOn` asks for them again, once whoever hears this has seen to it. */
  onStopped?: (why: Stopped, goOn: () => void) => void;
  /** Goes to a page, or to the nearest there is. */
  jump?: Ref<(n: number) => void>;
}): JSX.Element {
  const { id, pages } = file;
  const blurred = withheld && (file.reason === 'explicit' || file.state === 'checking');
  const col = useRef<HTMLDivElement>(null);
  const phone = useIsMobile();
  const gap = phone ? 8 : 18;
  /** What there is for them: on a phone their own width, which is the screen's, and otherwise the view's width and height. */
  const [room, setRoom] = useState<{ width: number; height: number } | null>(null);
  const shape = shapeOf(file);
  const width = !room ? 0 : phone ? room.width : pageWidth(zoom, room, shape, gap);
  // Not by `file`: the same one is asked for again now and then, and is another object each time.
  const boxes = useMemo(() => (width ? layoutPages(file, width, gap) : []), [id, pages, width, gap]);

  const [open, setOpen] = useState<{ of: string; loader: PageLoader } | null>(null);
  const loader = open?.of === id ? open.loader : null; // that of the file before is about to be closed
  useLayoutEffect(() => {
    if (withheld) return;
    const mine = createPageLoader({ id, pages });
    setOpen({ of: id, loader: mine });
    return () => {
      mine.close();
      setOpen(null);
    };
  }, [id, pages, withheld]);

  const [seen, setSeen] = useState({ of: id, ...START });
  const at = seen.of === id ? seen : START;
  /** Where one is: how far into the page, as a part of it, or how far above it, as a part of the view (below 0). */
  const spot = useRef<{ of: string; page: number; part: number } | null>(null);
  /** How far down it was scrolled from here. Until somebody scrolls on, one is where that was meant to lead. */
  const put = useRef<number | null>(null);
  /** What lies in the middle of the view from left to right, as a part of the pages' width. */
  const middle = useRef(0.5);
  /** What lay under the pointer when it asked for another level, and is to stay there. */
  const held = useRef<{ page: number; down: number; across: number; x: number; y: number } | null>(null);

  /** The box that scrolls, how far down the pages its view begins, and how high that is. */
  function measure() {
    const box = scrollerOf(col.current!) as HTMLElement;
    const covered = parseFloat(getComputedStyle(box).scrollPaddingTop) || 0;
    const top = box.getBoundingClientRect().top + covered - col.current!.getBoundingClientRect().top;
    return { box, top, height: box.clientHeight - covered };
  }
  function look() {
    const { box, top, height } = measure();
    const now = pagesInView(boxes, top, height);
    // The page asked for may be so near the end that there is no room to have it at the top, and after a phone has been
    // turned another may fill more of the view. One is at it all the same, and turning the phone back leads to the same place.
    if (spot.current?.of === id && put.current === box.scrollTop) {
      now.current = spot.current.page;
    } else {
      put.current = null;
      spot.current = spotOf(now.current, top, height);
    }
    loader?.see(now.first, now.last);
    if (seen.of !== id || seen.first !== now.first || seen.last !== now.last || seen.current !== now.current) setSeen({ of: id, ...now });
    return now;
  }
  function spotOf(page: number, top: number, height: number) {
    const box = boxes[page - 1]!;
    const into = top - box.top;
    return { of: id, page, part: into / (into < 0 ? height : box.height) };
  }
  /** The room there is now, or null where the pages are laid out for just that. */
  function newRoom() {
    const { box, height } = measure();
    const now = phone ? { width: col.current!.clientWidth, height: 0 } : { width: box.clientWidth, height };
    return now.width === room?.width && now.height === room.height ? null : now;
  }
  const looks = useRef({ look, newRoom });
  looks.current = { look, newRoom };
  useLayoutEffect(() => {
    const el = col.current!;
    const box = scrollerOf(el);
    // Between another size and its layout there is nothing to go by: the heights are still those of the last one.
    const onScroll = () => {
      if (looks.current.newRoom()) return;
      const [view, pages] = [box.getBoundingClientRect(), el.getBoundingClientRect()];
      middle.current = (view.left + box.clientWidth / 2 - pages.left) / pages.width || 0.5;
      looks.current.look();
    };
    const onSize = () => {
      const now = looks.current.newRoom();
      if (now) setRoom(now);
      else onScroll();
    };
    onSize();
    box.addEventListener('scroll', onScroll, { passive: true });
    const watcher = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(onSize);
    watcher?.observe(el);
    watcher?.observe(box);
    return () => {
      box.removeEventListener('scroll', onScroll);
      watcher?.disconnect();
    };
  }, [phone]);
  useLayoutEffect(() => {
    if (width) onPercent?.(percentOf(width));
  }, [width, onPercent]);

  // At another width the pages have other heights: the one that one was at stays where it was. A file that has taken the
  // place of another begins where that one was; if one has gone on to it, its heading scrolls it to where it belongs.
  useLayoutEffect(() => {
    if (!boxes.length) return;
    const { current: was } = spot;
    const hold = held.current;
    held.current = null;
    if (hold) {
      const { box } = measure();
      const { top, left } = col.current!.getBoundingClientRect();
      const page = boxes[hold.page - 1]!;
      box.scrollTop += top + page.top + hold.down * page.height - hold.y;
      box.scrollLeft += left + hold.across * width - hold.x;
      put.current = null; // the page that one is at now may be another
    } else if (was?.of === id) {
      const { box, top, height } = measure();
      const page = boxes[was.page - 1]!;
      const by = page.top + was.part * (was.part < 0 ? height : page.height) - top;
      if (Math.abs(by) >= 1) box.scrollTop += by;
      put.current = box.scrollTop;
      box.scrollLeft = middle.current * width + EDGE - box.clientWidth / 2;
    }
    look();
  }, [boxes, room?.width, room?.height]);

  // Not React's own `onWheel`, which cannot keep the browser from enlarging the whole window.
  const turn = useRef((_: WheelEvent) => {});
  const turned = useRef(0);
  turn.current = (e) => {
    if (!e.ctrlKey || !onZoom || phone || !boxes.length) return;
    e.preventDefault();
    turned.current += e.deltaMode ? e.deltaY * TURN : e.deltaY;
    if (Math.abs(turned.current) < TURN) return;
    const level = nextLevel(percentOf(width), turned.current < 0 ? 1 : -1);
    turned.current = 0;
    if (level === null) return;
    const { top, left } = col.current!.getBoundingClientRect();
    const page = pagesInView(boxes, e.clientY - top, gap + 1).first;
    const { top: from, height } = boxes[page - 1]!;
    held.current = { page, down: (e.clientY - top - from) / height, across: (e.clientX - left) / width, x: e.clientX, y: e.clientY };
    onZoom(level);
  };
  useEffect(() => {
    const box = scrollerOf(col.current!) as HTMLElement;
    const onWheel = (e: WheelEvent) => turn.current(e);
    box.addEventListener('wheel', onWheel, { passive: false });
    return () => box.removeEventListener('wheel', onWheel);
  }, []);

  /** The loader that has been told where one is. The first time it is told at once. */
  const told = useRef<PageLoader | null>(null);
  useEffect(() => {
    if (!loader || !boxes.length) return;
    const timer = setTimeout(() => {
      told.current = loader;
      const { first, last } = looks.current.look(); // the box may have been scrolled since, when a page is come back to
      loader.want(first, last);
    }, told.current === loader ? REST_MS : 0);
    return () => clearTimeout(timer);
  }, [loader, boxes, at.first, at.last]);

  const laid = boxes.length > 0;
  useLayoutEffect(() => {
    if (laid) onCurrent?.(at.current);
  }, [laid, id, at.current, onCurrent]);

  useImperativeHandle(jump, () => (n: number) => {
    const page = Math.min(Math.max(n, 1), pages);
    if (!boxes.length) return;
    const { box, top } = measure();
    if (page === 1) box.scrollTop = 0;
    else box.scrollTop += boxes[page - 1]!.top - gap - top;
    put.current = box.scrollTop;
    const now = measure();
    spot.current = spotOf(page, now.top, now.height);
    look();
    focusOn(page);
  }, [boxes, seen, loader]);
  /** For what has the focus and goes: the keys that scroll go on from the page. */
  const focusOn = (page: number) => (col.current!.children[page - 1] as HTMLElement).focus({ preventScroll: true });

  const stopped = useSyncExternalStore(loader?.subscribe ?? never, () => loader?.stopped() ?? null);
  const tell = useRef(onStopped);
  tell.current = onStopped;
  useEffect(() => {
    if (stopped) tell.current?.(stopped, () => loader!.again());
  }, [stopped, loader]);

  return (
    <>
      {stopped?.why === 'too-many' && (
        <div className="gal-over">
          <div className="gal-card">
            <Message tone="error">{tooManyPages(stopped.minutes)}</Message>
            <button type="button" className="btn gal-again" onClick={() => { focusOn(at.current); loader!.again(); }}>Try again</button>
          </div>
        </div>
      )}
      {!phone && <Flying at={at.current} of={pages} file={id} col={col} />}
      <div ref={col} className="gal-pages" style={phone || !width ? { gap } : { gap, width, marginInline: `max(${EDGE}px, (100% - ${width}px) / 2)` }} onContextMenu={refuse} onDragStart={refuse}>
        {boxes.map(({ height }, i) => {
          const near = i + 1 >= at.first - AROUND && i + 1 <= at.last + AROUND;
          return (
            <Sheet
              key={i}
              n={i + 1}
              height={height}
              name={`Page ${i + 1} of ${pages}${blurred ? ', not shown' : ''}`}
              loader={near ? loader : null}
              blurred={near && blurred}
            />
          );
        })}
      </div>
    </>
  );
});

/** Beside the scrollbar, while pages fly by: the one that is there. On a phone, and for the keys, it is said elsewhere. */
function Flying({ at, of, file, col }: { at: number; of: number; file: string; col: RefObject<HTMLElement | null> }) {
  const [place, setPlace] = useState<{ top: number; right: number } | null>(null);
  /** Where one was a moment ago. */
  const from = useRef({ file, page: at, when: 0 });
  useLayoutEffect(() => {
    const now = performance.now();
    const { current: was } = from;
    const same = was.file === file;
    const fast = same && now - was.when < FLYING.ms && Math.abs(at - was.page) >= FLYING.pages;
    if (!same || fast || now - was.when >= FLYING.ms) from.current = { file, page: at, when: now };
    if (!same) return setPlace(null);
    if (!fast && !place) return;
    const box = scrollerOf(col.current!);
    const view = box.getBoundingClientRect();
    const bar = Math.max(THUMB, box.clientHeight ** 2 / box.scrollHeight);
    const down = box.scrollTop / (box.scrollHeight - box.clientHeight || 1);
    setPlace({ top: view.top + down * (box.clientHeight - bar) + bar / 2, right: window.innerWidth - view.left - box.clientWidth + 10 });
    const timer = setTimeout(() => setPlace(null), FLYING.after);
    return () => clearTimeout(timer);
  }, [at, file]);
  return place && <div className="gal-count gal-count--flying" style={place} aria-hidden="true">{at} of {of}</div>;
}

/** The place of a page. `loader`: null while it is far from the view. */
const Sheet = memo(function Sheet({ n, name, height, loader, blurred }: {
  n: number;
  name: string;
  height: number;
  loader: PageLoader | null;
  blurred: boolean;
}) {
  return (
    <div className="gal-paper" style={{ height }} tabIndex={-1} role="group" aria-label={name}>
      {loader && <Print n={n} name={name} loader={loader} />}
      {blurred && <div className="gal-blur"><span /><span /><span /><span /></div>}
    </div>
  );
});

/** What is on it. */
function Print({ n, name, loader }: { n: number; name: string; loader: PageLoader }) {
  const { state, url } = useSyncExternalStore(loader.subscribe, () => loader.page(n));
  const stopped = useSyncExternalStore(loader.subscribe, loader.stopped);
  if (url) return <img src={url} alt={name} draggable={false} />;
  if (state === 'failed') {
    return (
      <div>
        <Message tone="error">This page didn't load.</Message>
        <button
          type="button"
          className="btn gal-again"
          onClick={(e) => {
            e.currentTarget.closest<HTMLElement>('.gal-paper')!.focus({ preventScroll: true }); // the button goes
            loader.again(n);
          }}
        >
          Try again
        </button>
      </div>
    );
  }
  return stopped ? null : <p className="gal-paper__late">Loading…</p>;
}
