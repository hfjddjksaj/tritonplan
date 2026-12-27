/**
 * The brand at the left of the top bar, in the planner and in the gallery. With a gallery to go to it is a button whose
 * menu leads from one to the other. It knows neither of them: what has to happen before the page goes is the caller's.
 */
import { useRef, useState } from 'react';
import { useClickAway } from '../hooks/useClickAway';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { GALLERY_NAME, PRODUCT_NAME } from '../lib/brand';
import { nav } from '../lib/nav';
import { Calendar, ChevronDown, Pages, Trident } from './icons';
import { MenuRow } from './MenuRow';

const PLACES = [
  { place: 'planner', href: '/', name: 'Planner', note: 'Your classes on a weekly calendar', Icon: Calendar },
  { place: 'gallery', href: '/gallery', name: GALLERY_NAME, note: 'Syllabi and slides from past quarters', Icon: Pages },
] as const;

/** In a button it is a span: that may hold no div. */
function Brand({ as: As, sub }: { as: 'span' | 'div'; sub: string }) {
  return (
    <As className="brand">
      <Trident className="brand__mark" size={22} />
      <span>
        {PRODUCT_NAME} <span className="brand__sub">· {sub}</span>
      </span>
    </As>
  );
}

/** The planner's switch with its menu open, as a picture of where the gallery is found. */
export function BrandSwitchPicture() {
  return (
    <div className="brandsw brandsw--picture" aria-hidden="true">
      <span className="brandsw__btn">
        <Brand as="span" sub="UCSD" />
        <ChevronDown size={13} strokeWidth={2.2} />
      </span>
      <div className="menu menu--left">
        {PLACES.map(({ place, name, note, Icon }) => (
          <MenuRow key={place} still icon={<span className="brandsw__icon"><Icon size={17} /></span>} here={place === 'planner'} note={note}>
            {name}
          </MenuRow>
        ))}
      </div>
    </div>
  );
}

export function BrandSwitch({
  at,
  gallery,
  beforeLeaving,
}: {
  at: 'planner' | 'gallery';
  /** There is a gallery. Without one the brand is a name, as it always was. */
  gallery: boolean;
  /** Awaited before a plain click leaves for the other place. */
  beforeLeaving?: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const leaving = useRef(false);
  const close = () => {
    setOpen(false);
    // The focus goes back to the button; but a press elsewhere may give it to what it hit, and does so only after this.
    setTimeout(() => {
      if (document.activeElement === document.body) button.current?.focus();
    });
  };
  useClickAway(open, wrap, close);
  useEscapeKey(close, open);

  const sub = at === 'planner' ? 'UCSD' : GALLERY_NAME;
  if (!gallery) return <Brand as="div" sub={sub} />;

  async function go(href: string) {
    if (leaving.current) return;
    leaving.current = true;
    await beforeLeaving?.().catch(() => {});
    // Free again: the browser may ask about unsaved changes, and the answer may be to stay.
    leaving.current = false;
    nav.assign(href);
  }
  return (
    <div className="menu-wrap brandsw" ref={wrap}>
      <button
        type="button"
        className="brandsw__btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${PRODUCT_NAME} ${sub}: switch between Planner and ${GALLERY_NAME}`}
        ref={button}
        onClick={() => setOpen(!open)}
      >
        <Brand as="span" sub={sub} />
        <ChevronDown size={13} strokeWidth={2.2} />
      </button>
      {open && (
        <div className="menu menu--left" role="menu">
          {PLACES.map(({ place, href, name, note, Icon }) => (
            <MenuRow
              key={place}
              icon={<span className="brandsw__icon"><Icon size={17} /></span>}
              href={href}
              here={place === at}
              note={note}
              onClick={(e) => {
                close();
                // A new tab or window is the browser's, and this page stays.
                if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                if (place !== at) void go(href);
              }}
            >
              {name}
            </MenuRow>
          ))}
        </div>
      )}
    </div>
  );
}
