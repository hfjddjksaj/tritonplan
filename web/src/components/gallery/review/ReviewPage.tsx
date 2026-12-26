/**
 * The page where the gallery's owner decides: at the left what waits, at the right the file, over its pages why it waits
 * and what can be done with it. After a decision the next one is open. On a phone the list and a file are a page each.
 */
import { useEffect, useRef, useState } from 'react';
import { quarterLabel } from '@triton/shared';
import { useLock } from '../../../hooks/useLock';
import { apiPost } from '../../../lib/cloud/api';
import { forget, useAnswer } from '../../../lib/gallery/answers';
import { failedText, FILE_GONE, fileName, fileTitle, pageTitle } from '../../../lib/gallery/copy';
import { useFile, type FileState, type FileView } from '../../../lib/gallery/file';
import { GalleryLink, go, PageHeading, useTitle } from '../../../lib/gallery/nav';
import { QUEUE, whyHeld, type HeldFile, type OwnerQueue } from '../../../lib/gallery/owner';
import type { ReviewTab } from '../../../lib/gallery/routes';
import { pluralize } from '../../../lib/format';
import { Away, Card } from '../Home';
import { ChevronLeft, Page, Slide } from '../icons';
import { Pages } from '../Pages';
import { useSession } from '../session';
import { OwnerActions } from './OwnerActions';
import { WhyHeld } from './WhyHeld';
import '../../../styles/review.css';

/** So long after a file has come up its buttons do nothing: a second click was meant for the one before. */
const FILE_LOCK_MS = 1_000;

const TABS: [ReviewTab, string][] = [['held', 'Held'], ['reports', 'Reports'], ['files', 'All files']];
const STILL_TO_COME = { reports: "The list of reports isn't here yet.", files: "The list of all files isn't here yet." };
const review = (tab: ReviewTab, id: string | null = null) => ({ page: 'review', tab, id }) as const;

const NOBODY: HeldFile[] = [];

export default function ReviewPage({ tab, id, phone }: { tab: ReviewTab; id: string | null; phone: boolean }): JSX.Element {
  const { owner, expired, refresh } = useSession();
  const { value, current, failed, again } = useAnswer<OwnerQueue>(owner ? QUEUE : null);
  // It stays when the session ends, like all that is on screen then.
  const [last, setLast] = useState(value);
  if (value && value !== last) setLast(value);
  const queue = value ?? last;
  /** Decided here, and perhaps still in the list. Until one that was asked for afterwards has come. */
  const [decided, setDecided] = useState<string[]>([]);
  if (current && decided.length) setDecided([]);
  const listed = queue?.held ?? NOBODY;
  const held = listed.filter((f) => !decided.includes(f.id));
  const totals: Partial<Record<ReviewTab, number>> = queue
    ? { held: queue.heldTotal - (listed.length - held.length), reports: queue.reportsTotal }
    : {};

  /** Those that the list has no room for. */
  const beyond = queue ? queue.heldTotal - listed.length : 0;
  const list = useRef<HTMLDivElement>(null);

  // Whoever is not the owner any more finds out, and is led to the front page.
  const refused = failed?.status;
  useEffect(() => {
    if (refused === 404) void refresh();
    else if (refused === 401 || refused === 403) void expired();
  }, [refused, refresh, expired]);

  // A list from before may begin with one that waits no longer.
  const known = queue !== null && (current || failed !== null);
  const first = !phone && tab === 'held' && id === null && known ? held[0]?.id : undefined;
  useEffect(() => {
    if (first) go(review('held', first), 'replace');
  }, [first]);

  /** Where in the list the open file is, or was. */
  const place = useRef(0);
  const at = held.findIndex((f) => f.id === id);
  if (at >= 0) place.current = at;
  /** On from the open file, once it and what else was decided with it are done: to what has come to its place. */
  function goOn(gone: string[]) {
    const left = held.filter((f) => !gone.includes(f.id));
    setDecided([...decided, ...gone]);
    if (id !== null && gone.includes(id)) go(review('held', (left[place.current] ?? left[0])?.id ?? null), 'replace');
  }

  const nothing = tab !== 'held' ? STILL_TO_COME[tab] : known && !held.length ? 'Nothing is waiting.' : null;
  return (
    <>
      {!(phone && id !== null) && (
        <div className="rail gal-rail" role={phone ? 'main' : 'navigation'} aria-label="Review">
          {phone && <Unopened ready={known} />}
          <div className="rail__head">
            <div className="tabs gal-tabs">
              {TABS.map(([to, label]) => (
                <GalleryLink key={to} to={review(to)} className={`tab${to === tab ? ' tab--active' : ''}`} aria-current={to === tab ? 'page' : undefined}>
                  {label} {!!totals[to] && <span className="tab__badge">{totals[to]}</span>}
                </GalleryLink>
              ))}
            </div>
          </div>
          <div ref={list} className="rail__scroll" tabIndex={-1}>
            {!queue && failed && refused !== 401 && refused !== 403 && <Away failed={failed} again={again} />}
            {tab === 'held' && (
              <Unchecked
                files={held}
                onSent={(ids) => {
                  list.current!.focus(); // the button goes
                  goOn(ids);
                }}
              />
            )}
            {tab === 'held' && held.length > 0 && (
              <ul className="gal-list" aria-label="Held files">
                {held.map((file) => <Row key={file.id} file={file} open={file.id === id} />)}
              </ul>
            )}
            {tab === 'held' && beyond > 0 && <p className="gal-none">{beyond} more {beyond === 1 ? 'comes' : 'come'} up once these are done.</p>}
            {nothing && (phone || id !== null) && <p className="gal-none">{nothing}</p>}
          </div>
        </div>
      )}
      {id !== null ? (
        <Pane
          key={`${tab} ${id}`}
          tab={tab}
          id={id}
          phone={phone}
          row={listed.find((f) => f.id === id)}
          onDecided={() => { if (tab === 'held') goOn([id]); }}
        />
      ) : !phone && (
        <main className="gal-main" aria-busy={!known && !failed}>
          {nothing ? <Nothing text={nothing} /> : !first && <Unopened ready={known} />}
        </main>
      )}
    </>
  );
}

/** Where no file is open, its heading is the page's. */
function Unopened({ ready }: { ready: boolean }) {
  useTitle(pageTitle(review('held')));
  return <PageHeading ready={ready} className="sr-only">Review</PageHeading>;
}
function Nothing({ text }: { text: string }) {
  useTitle(pageTitle(review('held')));
  return <Card title={text}>{null}</Card>;
}

function Row({ file, open }: { file: HeldFile; open: boolean }) {
  const row = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (open) row.current!.scrollIntoView({ block: 'nearest' });
  }, [open]);
  return (
    <li ref={row}>
      <GalleryLink to={review('held', file.id)} className="gal-item" aria-current={open || undefined}>
        <span className="gal-file__icon">{file.kind === 'syllabus' ? <Page size={16} /> : <Slide size={17} />}</span>
        <div className="gal-up__main">
          <p className="gal-up__title">{fileName(file)}</p>
          <p className="gal-up__meta">{file.course}, {quarterLabel(file.quarter)}</p>
          <p className="gal-item__why">{whyHeld(file).short}</p>
        </div>
      </GalleryLink>
    </li>
  );
}

/** After the review has been away for a while, or the day's number of them was used up. */
function Unchecked({ files, onSent }: { files: HeldFile[]; onSent: (ids: string[]) => void }) {
  const { say, expired, refresh } = useSession();
  const [out, setOut] = useState(false);
  const sent = useRef(onSent);
  sent.current = onSent;
  const those = files.filter((f) => f.reason === 'unavailable').map((f) => f.id);
  if (!those.length) return null;
  const many = (n: number) => `${n} ${pluralize(n, 'file')}`;

  async function send() {
    if (out) return;
    setOut(true);
    const r = await apiPost('/api/gallery/owner/recheck', {});
    setOut(false);
    if (!r.ok) return r.status === 401 || r.status === 403 ? void expired() : say(failedText(r));
    for (const path of ['/owner/', '/files/']) forget(path);
    void refresh();
    const { count } = r.body as { count: number };
    say(`${many(count)} ${count === 1 ? 'is' : 'are'} being checked again.`, true);
    sent.current(those);
  }
  return (
    <div className="callout gal-recheck">
      <p className="callout__text">Claude couldn't check {many(those.length)}.</p>
      <div className="callout__actions">
        <button type="button" className="btn btn--sm" aria-busy={out || undefined} onClick={() => void send()}>
          Check {those.length === 1 ? 'it' : 'them'} again
        </button>
      </div>
    </div>
  );
}

/** What a file is called in, for the owner alone. */
const STATES: Partial<Record<FileState, [label: string, look: string]>> = {
  checking: ['Being checked', 'gold'],
  asking: ['Waiting for its uploader', 'gold'],
  shown: ['In the gallery', 'ok'],
  hidden: ['Hidden', 'gold'],
  blocked: ['Taken down', 'danger'],
  refused: ['Refused', 'danger'],
  failed: ['Failed', 'danger'],
};

/** 'CSE 12 slides, Fall 2026, Theo Lindqvist, 8 pages' */
const about = ({ course, kind, quarter, instructors, pages }: FileView) =>
  [`${course} ${kind}`, quarterLabel(quarter), ...instructors, pages > 0 && `${pages} ${pluralize(pages, 'page')}`].filter(Boolean).join(', ');

/** An open file. Another one is another pane: nothing done with this one, or allowed for it, goes over. */
function Pane({ tab, id, phone, row, onDecided }: {
  tab: ReviewTab;
  id: string;
  phone: boolean;
  row: HeldFile | undefined;
  /** It waits no longer. */
  onDecided: () => void;
}) {
  const { file, gone, failed, again, onStopped } = useFile(id);
  // What was said of it stays with it once it is out of the list.
  const [held, setHeld] = useState(row);
  if (row && row !== held) setHeld(row);
  // The list knows enough of it to begin with.
  const view: FileView | null = file ?? (held ? { ...held, pages: held.pages ?? 0, sizes: [], state: 'held' } : null);
  const isHeld = view?.state === 'held';
  const explicit = view?.reason === 'explicit' || (isHeld && held?.reason === 'explicit');
  /** They have chosen to see its pages. */
  const [shown, setShown] = useState(false);
  const seen = !explicit || shown;
  // In another state other buttons are under the pointer.
  const locked = useLock(FILE_LOCK_MS, file && `${file.id} ${file.state}`);
  const jump = useRef<(n: number) => void>(null);
  const whatToDo = useRef<() => void>(null);

  // Another has taken its place.
  const standing = file && file.id !== id ? file.id : null;
  useEffect(() => {
    if (standing) go(review(tab, standing), 'replace');
  }, [standing, tab]);
  // The list still has it, so that is from before.
  const stale = row !== undefined && (gone || (file !== null && file.state !== 'held'));
  useEffect(() => {
    if (stale) forget(QUEUE);
  }, [stale]);
  useTitle(view && fileTitle(view));

  const none = gone || failed !== null;
  const pill = view?.state && STATES[view.state];
  return (
    <main className="gal-view" aria-busy={!file && !none}>
      {(phone || !none) && (
        <div className="gal-bar">
          {phone && (
            <GalleryLink to={review(tab)} className="btn btn--ghost gal-bar__back" aria-label="Back to the list">
              <ChevronLeft size={20} />
            </GalleryLink>
          )}
          {view && !none && (
            <>
              <div className="gal-bar__what">
                <PageHeading atOnce className="gal-bar__title">{fileName(view)}</PageHeading>
                <p className="gal-bar__meta">{about(view)}</p>
              </div>
              {pill && <span className={`pill pill--${pill[1]}`}>{pill[0]}</span>}
              <OwnerActions
                file={view}
                held={isHeld ? held : undefined}
                seen={seen}
                locked={locked}
                whatToDo={whatToDo}
                onDone={(action) => { if (isHeld && action !== 'move') onDecided(); }}
              />
            </>
          )}
        </div>
      )}
      {none ? (
        <Card title={failed ? failedText(failed) : FILE_GONE} ready={!failed}>
          {failed
            ? <button type="button" className="btn" onClick={again}>Try again</button>
            : <GalleryLink to={review('held')} className="btn">Held files</GalleryLink>}
        </Card>
      ) : view && (
        <>
          {(isHeld || explicit) && (
            <WhyHeld
              file={view}
              held={isHeld ? held : undefined}
              seen={shown}
              locked={locked}
              onShow={() => {
                setShown(true);
                jump.current?.(1); // the button goes
              }}
              onWhatToDo={() => whatToDo.current!()}
            />
          )}
          {file && <Pages file={file} withheld={!seen} jump={jump} onStopped={onStopped} />}
        </>
      )}
    </main>
  );
}
