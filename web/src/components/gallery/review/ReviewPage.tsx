/**
 * The page where the gallery's owner decides: at the left what waits, at the right the file, over its pages why it waits
 * and what can be done with it. After a decision the next one is open. On a phone the list and a file are a page each.
 */
import { useEffect, useRef, useState } from 'react';
import { quarterLabel } from '@triton/shared';
import { forget, useAnswer, type Failed } from '../../../lib/gallery/answers';
import { failedText, FILE_GONE, fileName, fileTitle, pageTitle } from '../../../lib/gallery/copy';
import { useFile, type FileView } from '../../../lib/gallery/file';
import { GalleryLink, go, PageHeading, useTitle } from '../../../lib/gallery/nav';
import {
  ownerPost, QUEUE, reportsByFile, whatHappened, whyHeld, type HeldFile, type ListedState, type OwnerAction, type OwnerQueue,
} from '../../../lib/gallery/owner';
import type { ReviewTab } from '../../../lib/gallery/routes';
import { pluralize } from '../../../lib/format';
import { FileBar } from '../FileBar';
import { Away, Card } from '../Home';
import { ChevronLeft } from '../icons';
import { Pages } from '../Pages';
import { useSession } from '../session';
import { FileList, StatePick, useEnded } from './AllFiles';
import { FileRow } from './FileRow';
import { useOwned } from './owned';
import { OwnerActions } from './OwnerActions';
import { ReportList, ReportNotes } from './Reports';
import { StatePill } from './StatePill';
import { WholeLabel } from './WholeLabel';
import { WhyHeld } from './WhyHeld';
import '../../../styles/review.css';

/** Each tab: what it is called, and the way back to its list. */
const TABS: [ReviewTab, label: string, back: string][] = [
  ['held', 'Held', 'Held files'], ['reports', 'Reports', 'Reports'], ['files', 'All files', 'All files'],
];
/** Those of an action after which no report about the file is open. */
const ANSWERS_REPORTS: OwnerAction[] = ['block', 'refuse', 'refuse_ban', 'remove'];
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
  const reported = reportsByFile(queue?.reports ?? []).filter((r) => !decided.includes(r.fileId));
  const moreReports = queue ? queue.reportsTotal - queue.reports.length : 0;
  const list = useRef<HTMLDivElement>(null);
  /** Which files of All files are listed. It stays while one of them is open. */
  const [state, setState] = useState<ListedState>('hidden');

  // Whoever is not the owner any more finds out, and is led to the front page.
  const refused = failed?.status;
  useEffect(() => {
    if (refused === 404) void refresh();
    else if (refused === 401 || refused === 403) void expired();
  }, [refused, refresh, expired]);

  // A list from before may begin with one that waits no longer.
  const news = queue !== null && (current || failed !== null);
  /** The files of the tab that waits to be gone through, in its order. */
  const waiting = tab === 'held' ? held.map((f) => f.id) : tab === 'reports' ? reported.map((r) => r.fileId) : [];
  const first = !phone && id === null && news ? waiting[0] : undefined;
  /** There has been a list since the page was opened. What it says stays while it is asked for again. */
  const [known, setKnown] = useState(news);
  if (news && !known) setKnown(true);
  useEffect(() => {
    if (first) go(review(tab, first), 'replace');
  }, [first, tab]);

  /** Where in the list the open file is, or was. */
  const place = useRef(0);
  const at = id === null ? -1 : waiting.indexOf(id);
  if (at >= 0) place.current = at;
  /** On from the open file, once it and what else was decided with it are done: to what has come to its place. */
  function goOn(gone: string[]) {
    const left = waiting.filter((one) => !gone.includes(one));
    setDecided([...decided, ...gone]);
    if (id !== null && gone.includes(id)) go(review(tab, left[place.current] ?? left[0] ?? null), 'replace');
  }

  const nothing = tab === 'held' ? known && !totals.held && 'Nothing is waiting.'
    : tab === 'reports' ? known && !totals.reports && 'No open reports.'
    : null;
  const empty = nothing || (tab === 'files' ? 'Choose a file to see it.' : null);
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
            {tab === 'files' && <StatePick state={state} onState={setState} />}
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
                {held.map((file) => (
                  <FileRow key={file.id} file={file} to={review('held', file.id)} open={file.id === id} why={whyHeld(file).short} />
                ))}
              </ul>
            )}
            {tab === 'held' && beyond > 0 && <p className="gal-none">{beyond} more {beyond === 1 ? 'comes' : 'come'} up once these are done.</p>}
            {tab === 'reports' && <ReportList files={reported} open={id} />}
            {tab === 'reports' && moreReports > 0 && (
              <p className="gal-none">{moreReports} more {moreReports === 1 ? 'report comes' : 'reports come'} up once these are closed.</p>
            )}
            {tab === 'files' && <FileList state={state} open={id} />}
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
          queue={queue}
          queueFailed={refused === 401 || refused === 403 ? null : failed}
          askQueue={again}
          onDecided={() => goOn([id])}
        />
      ) : !phone && (
        <main className="gal-main" aria-busy={!empty && !failed}>
          {empty ? <Nothing text={empty} /> : !first && <Unopened ready={known} />}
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
    const r = await ownerPost('/recheck', {});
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

/** 'CSE 12 slides, Fall 2026, Theo Lindqvist, 8 pages' */
const about = ({ course, kind, quarter, instructors, pages }: FileView) =>
  [`${course} ${kind}`, quarterLabel(quarter), ...instructors, pages > 0 && `${pages} ${pluralize(pages, 'page')}`].filter(Boolean).join(', ');

/** An open file. Another one is another pane: nothing done with this one, or allowed for it, goes over. */
function Pane({ tab, id, phone, queue, queueFailed, askQueue, onDecided }: {
  tab: ReviewTab;
  id: string;
  phone: boolean;
  queue: OwnerQueue | null;
  /** Why there is no newer one. */
  queueFailed: Failed | null;
  askQueue: () => void;
  /** It waits no longer. */
  onDecided: () => void;
}) {
  const opened = useFile(id);
  const { file, failed, again, onStopped } = opened;
  // The held tab goes by what waits, and that has not been ended.
  const ended = useEnded(id, tab !== 'held' && opened.gone);
  const owned = useOwned(id, opened, ended.file);
  const jump = useRef<(n: number) => void>(null);
  const whatToDo = useRef<() => void>(null);

  // Another has taken its place.
  const standing = file && file.id !== id ? file.id : null;
  useEffect(() => {
    if (standing) go(review(tab, standing), 'replace');
  }, [standing, tab]);
  const view = owned?.file;
  useTitle(view ? fileTitle(view) : null);

  const gone = opened.gone && !ended.file;
  /** It is gone, and whether it was ended is not known yet. */
  const looking = gone && tab !== 'held' && !ended.settled;
  /** Why there is no file to show, where it is not simply gone. */
  const problem = failed ?? (gone ? ended.failed : null);
  const none = gone || failed !== null;
  const deleted = view?.state === 'blocked' || view?.state === 'refused';
  /** What became of it, where an allowance has left nothing of it. */
  const [allowed, setAllowed] = useState<string | null>(null);
  // A reported file that cannot be opened: it may have been removed elsewhere, and its reports with it. If they are still
  // there, as of one whose pages are lost, they are to be read and closed all the same.
  const reportedStill = tab === 'reports' && gone && !looking && !!queue?.reports.some((r) => r.fileId === id);
  useEffect(() => {
    if (reportedStill) forget(QUEUE);
  }, [reportedStill]);
  const notes = (of: string) => {
    if (tab !== 'reports') return null;
    if (queue) return <ReportNotes id={of} queue={queue} onDone={onDecided} />;
    // On a computer the list at the left says it.
    return phone && queueFailed && (
      <div className="gal-why gal-quiet"><Away what="The reports about this file didn't load." failed={queueFailed} again={askQueue} /></div>
    );
  };
  const tryAgain = () => {
    (failed ? again : ended.again)();
    if (queueFailed) askQueue();
  };
  const pill = view?.state && view.state !== 'held' && <StatePill state={view.state} />;
  return (
    <main className="gal-view" aria-busy={looking || (!file && !deleted && !none)}>
      {(phone || !none) && (
        <FileBar>
          {phone && (
            <GalleryLink to={review(tab)} className="btn btn--ghost gal-bar__back" aria-label="Back to the list">
              <ChevronLeft size={20} />
            </GalleryLink>
          )}
          {owned && view && !none && (
            <>
              <div className="gal-bar__what">
                <PageHeading atOnce className="gal-bar__title">{fileName(view)}</PageHeading>
                {/* A phone's bar has no room for it beside the name. */}
                <p className="gal-bar__meta">{phone && pill}{about(view)}</p>
              </div>
              <div className="gal-bar__acts">
                {!phone && pill}
                <OwnerActions
                  owned={owned}
                  whatToDo={whatToDo}
                  onDone={(action, did) => {
                    if (view.state === 'blocked' && did.state === null) setAllowed(whatHappened(action, did));
                    if (tab === 'held' ? view.state === 'held' && action !== 'move' : tab === 'reports' && ANSWERS_REPORTS.includes(action)) {
                      onDecided();
                    }
                  }}
                />
              </div>
            </>
          )}
        </FileBar>
      )}
      {looking ? null : none ? (
        <>
          <Card title={problem ? failedText(problem) : allowed ?? FILE_GONE} ready={!problem}>
            {problem
              ? <button type="button" className="btn" onClick={tryAgain}>Try again</button>
              : <GalleryLink to={review(tab)} className="btn">{TABS.find(([to]) => to === tab)![2]}</GalleryLink>}
          </Card>
          {/* Where the file could not be had either, that is said already. */}
          {(reportedStill || (!queue && !problem)) && notes(id)}
        </>
      ) : owned && view && (
        <>
          <WholeLabel name={fileName(view)} from={about(view)} />
          {/* The button goes. */}
          <WhyHeld owned={owned} onShow={() => jump.current?.(1)} onWhatToDo={() => whatToDo.current!()} />
          {notes(view.id)}
          {deleted
            ? <p className="gal-why gal-quiet">Its pages are deleted.</p>
            : file && <Pages file={view} withheld={owned.withheld} jump={jump} onStopped={onStopped} />}
        </>
      )}
    </main>
  );
}
