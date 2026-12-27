/** A file that is open: its pages, the bar over them that says what it is, and beside them the course it belongs to. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { courseSlug } from '@triton/shared';
import { forget, useAnswer } from '../../lib/gallery/answers';
import { failedText, FILE_GONE, fileFrom, fileName, fileTitle } from '../../lib/gallery/copy';
import { useFile } from '../../lib/gallery/file';
import { placeOf, type CourseListing, type Place } from '../../lib/gallery/listing';
import { GalleryLink, go, PageHeading, useTitle } from '../../lib/gallery/nav';
import { useZoom } from '../../lib/gallery/zoom';
import { nav } from '../../lib/nav';
import { Dialog } from '../Dialog';
import { Field, Message } from '../Field';
import { FileFrame } from './FileFrame';
import { FileRail } from './FileRail';
import { Card } from './Home';
import { ChevronLeft, Flag } from './icons';
import { Pages } from './Pages';
import type { Reported } from './ReportDialog';
import { useSceneryOf } from './Scene';
import { useSession } from './session';
import { ZoomControl } from './ZoomControl';

export interface OwnerFileProps {
  id: string;
  opened: ReturnType<typeof useFile>;
  /** Where what is said over the pages goes. */
  slot: HTMLElement | null;
  /** Where the state goes on a phone, whose bar has no room for it beside the name; undefined: it stays with the buttons. */
  pillSlot: HTMLElement | null | undefined;
  jump: RefObject<(n: number) => void>;
  /** Stands for the pages of the file as it is now. */
  of: string;
  /** Says `of` when those pages may be asked for, and null when not. */
  onAllow: (of: string | null) => void;
  /** Something was done after which there is no file here any more. */
  onEnded: (line: string) => void;
}

/** Where the owner's buttons do not come, as after a deploy, it says so, and nothing explicit is asked for. */
function NoButtons({ opened: { file }, slot, pillSlot, of, onAllow }: OwnerFileProps) {
  const allowed = file && file.reason !== 'explicit' ? of : null;
  useLayoutEffect(() => onAllow(allowed), [allowed, onAllow]);
  const said = (
    <div className="gal-lost">
      <Message tone="error">The buttons for this file didn't load.</Message>
      <button type="button" className="btn btn--sm" onClick={() => nav.reload()}>Reload the page</button>
    </div>
  );
  if (pillSlot === undefined) return said;
  return slot && createPortal(said, slot); // a phone's bar has no room for it
}
type OwnerPart = (props: OwnerFileProps) => JSX.Element | null;
/** After this long it counts as missing, until it comes after all. */
const OWNER_PART_MS = 10_000;
/** Once it has come. It is kept rather than `lazy`, which paints once without it, and then what it says pushes the pages down. */
let ownerPart: OwnerPart | null = null;
let coming: Promise<void>[] | null = null;
/** The owner's part of the page, for them alone, asked for at once and not only with the file. null: on its way. */
function useOwnerPart(owner: boolean): OwnerPart | null {
  const [, come] = useState<OwnerPart | null>(null);
  useEffect(() => {
    if (!owner) return;
    coming ??= [
      import('./review/OwnerFile').then((part) => { ownerPart = part.default; }, () => { ownerPart = NoButtons; }),
      new Promise((late) => setTimeout(late, OWNER_PART_MS)).then(() => { ownerPart ??= NoButtons; }),
    ];
    for (const news of coming) void news.then(() => come(() => ownerPart));
  }, [owner]);
  return owner ? ownerPart : null;
}

/** What the rest of the gallery wants to know of an open file. */
export type FilePlace = Pick<Place, 'course' | 'quarter'>;
/** That, or undefined: it is not known yet. false: there is no file to show. null: nor is there a course to show. */
export type Filed = FilePlace | false | null | undefined;

export function FilePage({ id, phone, from, onPlace, onReport }: {
  id: string;
  phone: boolean;
  /** The course one has looked at last. What there is of it is known already, and says most of what is to be said of its files. */
  from: string | null;
  onPlace: (place: Filed) => void;
  onReport: (file: Reported) => void;
}): JSX.Element {
  const { access, owner } = useSession();
  const OwnerFile = useOwnerPart(owner);
  const opened = useFile(id);
  const { file, sure, gone, failed, again, onStopped } = opened;
  /** The course of the last file that was open here, which is still at hand when the next one is on its way, or gone. */
  const [course, setCourse] = useState<string | null>(null);
  const near = file?.course ?? course ?? from;
  const { value: listing } = useAnswer<CourseListing>(near && `/courses/${courseSlug(near)}`);
  const place: Place | null = file ?? (gone || failed || !listing ? null : placeOf(listing, id));
  if (place && place.course !== course) setCourse(place.course);

  // Another has taken the place of the one that was asked for.
  const standing = file?.id;
  const replaced = standing !== undefined && standing !== id;
  useEffect(() => {
    if (replaced) go({ page: 'file', id: standing }, 'replace');
  }, [replaced, standing]);
  // Either way its course lists it no longer.
  useEffect(() => {
    if (course && (gone || replaced)) forget(`/courses/${courseSlug(course)}`);
  }, [course, gone, replaced]);

  /** The pages wait for the owner's part: it says something over them, which would push them down. */
  const waiting = owner && !OwnerFile;
  const quarter = place?.quarter;
  const none = gone || failed !== null;
  const lost = gone && !course;
  useLayoutEffect(() => {
    onPlace(place ? { course: place.course, quarter: place.quarter } : lost ? null : none ? false : undefined);
    return () => onPlace(undefined);
  }, [onPlace, place?.course, quarter, lost, none]);
  useSceneryOf(quarter ?? (gone || failed ? null : undefined));
  useTitle(place && fileTitle(place));

  /** The page one is at, from the pages that are on screen now. The same file may be on screen a second time, after another. */
  const [at, setAt] = useState<{ of: string; page: number } | null>(null);
  if (at && at.of !== standing) setAt(null);
  const onCurrent = useCallback((page: number) => { if (standing) setAt({ of: standing, page }); }, [standing]);
  const here = file && at?.of === file.id ? { page: at.page, of: file.pages } : null;
  const jump = useRef<(n: number) => void>(null);
  const goTo = (n: number) => jump.current?.(n);
  const [zoom, setZoom] = useZoom(file?.kind);
  const [percent, setPercent] = useState(0);
  /** The file one is asked the page of. */
  const [asking, setAsking] = useState<string | null>(null);
  if (asking && (asking !== standing || !access)) setAsking(null); // the check comes in its place, not over it

  /** The owner's: where what is said over the pages goes, the pages that may be asked for, and what became of the file. */
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const [allowed, setAllowed] = useState<string | null>(null);
  const [ended, setEnded] = useState<{ id: string; line: string } | null>(null);
  const [pillSlot, setPillSlot] = useState<HTMLSpanElement | null>(null);
  // The reason says whether it may be explicit. Only then is the state part of it: of another file the pages that are
  // there stay when the owner hides it or puts it back.
  const pagesOf = !file ? '' : `${file.id} ${file.reason === 'explicit' ? `explicit ${file.state}` : file.reason}`;
  // Nothing that may be explicit comes up unasked, not even for the owner, who alone can open it, and of a held file only
  // the list says whether it may be.
  const withheld = !sure || (!(owner && allowed === pagesOf) && (file?.reason === 'explicit' || (owner && file?.state === 'held')));

  const report = place && (
    <button
      type="button"
      className="btn btn--sm gal-bar__report"
      aria-label="Report this file"
      onClick={() => onReport({ ...place, id: standing ?? id })}
    >
      <Flag size={14} /> <span>Report</span>
    </button>
  );

  return (
    <>
      {!phone && !lost && <FileRail course={course} id={standing ?? id} quarter={quarter ?? null} />}
      {none ? (
        <main key="none" className="gal-main">
          <Card title={failed ? failedText(failed) : ended?.id === id ? ended.line : FILE_GONE} ready={!failed}>
            {failed
              ? <button type="button" className="btn" onClick={again}>Try again</button>
              : <GalleryLink to={{ page: 'home' }} className="btn">All courses</GalleryLink>}
          </Card>
        </main>
      ) : (
        <FileFrame
          key="file"
          busy={!file || waiting}
          bar={(
            <>
              {phone && (
                <GalleryLink
                  to={place ? { page: 'course', course: place.course, quarter: place.quarter } : near ? { page: 'course', course: near, quarter: null } : { page: 'home' }}
                  className="btn btn--ghost gal-bar__back"
                  aria-label={near ? 'Back to the course' : 'All courses'}
                >
                  <ChevronLeft size={20} />
                </GalleryLink>
              )}
              {place && (
                <>
                  <div className="gal-bar__what">
                    <PageHeading atOnce ready={here !== null} className="gal-bar__title">{fileName(place)}</PageHeading>
                    <p className="gal-bar__meta">{owner && phone && <span ref={setPillSlot} />}{fileFrom(place)}</p>
                  </div>
                  {!phone && here && (
                    <div className="gal-bar__view">
                      <ZoomControl zoom={zoom} percent={percent} onZoom={setZoom} />
                      <PageNumber key={standing} {...here} onGo={goTo} />
                    </div>
                  )}
                  <div className="gal-bar__acts">
                    {OwnerFile && file ? (
                      <OwnerFile
                        id={id}
                        opened={opened}
                        slot={slot}
                        pillSlot={phone ? pillSlot : undefined}
                        jump={jump}
                        of={pagesOf}
                        onAllow={setAllowed}
                        onEnded={(line) => setEnded({ id, line })}
                      />
                    ) : report}
                  </div>
                </>
              )}
            </>
          )}
        >
          {owner && <div ref={setSlot} className="gal-slot" />}
          {file && waiting && <p className="gal-card gal-paper__late gal-wait">Loading…</p>}
          {file && !waiting && (
            <Pages
              file={file}
              zoom={zoom}
              withheld={withheld}
              onZoom={setZoom}
              onPercent={setPercent}
              onCurrent={onCurrent}
              onStopped={onStopped}
              jump={jump}
            />
          )}
          {phone && here && (
            <button
              type="button"
              className="gal-count"
              aria-label={`Page ${here.page} of ${here.of}. Go to a page`}
              onClick={() => setAsking(standing!)}
            >
              {here.page} of {here.of}
            </button>
          )}
        </FileFrame>
      )}
      {asking && here && <GoToPage of={here.of} onGo={goTo} onClose={() => setAsking(null)} />}
    </>
  );
}

/** What somebody has typed as the number of a page, or null when it is none. */
const numberIn = (typed: string): number | null => (/^\d+$/.test(typed.trim()) ? Number(typed) : null);

/** The page one is at, and with another number typed over it and Enter, that one. */
function PageNumber({ page, of, onGo }: { page: number; of: number; onGo: (n: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const go = (e: FormEvent) => {
    e.preventDefault();
    const n = numberIn(typed ?? '');
    setTyped(null);
    if (n !== null) onGo(n);
  };
  return (
    <form onSubmit={go}>
      <label className="gal-bar__page">
        Page <input
          className="field__input mono"
          inputMode="numeric"
          autoComplete="off"
          aria-label="Page number"
          maxLength={9}
          value={typed ?? page}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setTyped(e.target.value)}
          onBlur={() => setTyped(null)}
        /> of {of}
      </label>
    </form>
  );
}

/** The same on a phone, where there is no room for the field. */
function GoToPage({ of, onGo, onClose }: { of: number; onGo: (n: number) => void; onClose: () => void }) {
  const [typed, setTyped] = useState('');
  const [wrong, setWrong] = useState(false);
  const go = (e: FormEvent) => {
    e.preventDefault();
    const n = numberIn(typed);
    if (n === null) return setWrong(true);
    onGo(n);
    onClose();
  };
  return (
    <Dialog label="Go to a page" title="Go to a page" onClose={onClose}>
      <form onSubmit={go} noValidate>
        <div className="fields">
          <Field
            label={`Page, 1 to ${of}`}
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            maxLength={9}
            error={wrong ? `Enter a number from 1 to ${of}.` : undefined}
            value={typed}
            onChange={(e) => { setTyped(e.target.value); setWrong(false); }}
          />
        </div>
        <div className="mappop__actions">
          <button type="submit" className="btn btn--primary">Go</button>
        </div>
      </form>
    </Dialog>
  );
}
