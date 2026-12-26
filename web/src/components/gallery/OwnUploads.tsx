/** What became of the files one has added: first those still on their way, then the last 30 days, the newest on top. */
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { quarterLabel, type GalleryKind } from '@triton/shared';
import { useFocusNext } from '../../hooks/useFocusNext';
import { fileName, firstOf, uploadLine } from '../../lib/gallery/copy';
import { GalleryLink } from '../../lib/gallery/nav';
import type { OwnUpload } from '../../lib/gallery/own-uploads';
import type { QueueItem } from '../../lib/gallery/upload-queue';
import { Check, Clock, Eye, WarnCircle } from '../icons';
import { Away } from './Home';
import { Minus, Page, Slide } from './icons';
import { useDesk } from './session';

/** What has changed in the list since it was last told, for those who do not see it. How far a file has got is not. */
function News({ items, rows }: { items: readonly QueueItem[]; rows: readonly OwnUpload[] | null }) {
  /** What was so before, by the key of an upload and by the id it has with the server. */
  const before = useRef(new Map<string, string>());
  const [news, setNews] = useState({ n: 0, lines: [] as string[] });
  const say = (lines: string[]) => { if (lines.length) setNews(({ n }) => ({ n: n + 1, lines: firstOf(lines) })); };
  const isNew = (key: string, state: string) => {
    const was = before.current.get(key);
    before.current.set(key, state);
    return was !== undefined && was !== state;
  };
  const lineOf = (file: Pick<OwnUpload, 'kind' | 'title' | 'course'>, line: string) => `${fileName(file)}, ${file.course}: ${line}`;
  useEffect(() => {
    say(items.flatMap(({ key, id, state, problem, placement }) => {
      if (id !== null) before.current.set(id, 'working');
      return isNew(key, state) && state === 'stopped' ? [lineOf(placement, problem!)] : [];
    }));
  }, [items]);
  useEffect(() => {
    say((rows ?? []).flatMap((r) => (isNew(r.id, r.status) && MARKS[r.status] ? [lineOf(r, uploadLine(r))] : [])));
  }, [rows]);
  // Always there: what comes together with its words is not read out. The same words once more are new ones.
  return <div className="sr-only" role="status">{news.lines.map((line, i) => <p key={`${news.n} ${i}`}>{line}</p>)}</div>;
}

/** The id of the heading over the list, which whoever shows it gives to one that can have the focus: it goes there when the button it was on is gone. */
export const OWN_HEADING = 'own-uploads';

/** `onAnswer`: they want to answer the question about this file. */
export function OwnUploads({ onAnswer }: { onAnswer: (upload: OwnUpload) => void }): JSX.Element {
  const { queue, own } = useDesk();
  const items = useSyncExternalStore(queue.subscribe, queue.items);
  const rows = useSyncExternalStore(own.subscribe, own.rows);
  const failed = useSyncExternalStore(own.subscribe, own.failed);
  const thanks = useSyncExternalStore(own.subscribe, own.thanks);

  // A file that has arrived is gone from the queue a moment before the list from the server has it. It stays meanwhile.
  const seen = useRef(new Map<string, QueueItem>());
  for (const item of items) seen.current.set(item.key, item);
  for (const { key, id } of seen.current.values()) if (rows?.some((r) => r.id === id)) seen.current.delete(key);
  const arrived = rows ? [...seen.current.values()].filter(({ key }) => !items.some((item) => item.key === key)) : [];
  const list = useRef<HTMLUListElement>(null);
  const focusNext = useFocusNext(list, '.gal-up__cancel', () => document.getElementById(OWN_HEADING)!);

  return (
    <>
      <News items={items} rows={rows} />
      {thanks && <p className="msg msg--notice">{thanks}</p>} {/* no `Message`: News has read it out */}
      <ul ref={list} className="gal-list gal-ups">
        {items.map((item, i) => (
          <Row key={item.key} {...item.placement}>
            <OnItsWay
              item={item}
              name={fileName(item.placement)}
              onCancel={() => {
                seen.current.delete(item.key);
                queue.cancel(item.key);
                focusNext(i);
              }}
              onAgain={() => {
                queue.again(item.key);
                focusNext(i);
              }}
            />
          </Row>
        ))}
        {arrived.map(({ key, placement }) => (
          <Row key={key} {...placement}><Status status="working" line={uploadLine({ status: 'working', format: 'pdf' })} /></Row>
        ))}
        {rows?.map((upload) => (
          <Row key={upload.id} {...upload}>
            <Status status={upload.status} line={uploadLine(upload)}>
              {upload.status === 'done' && (
                <GalleryLink
                  to={{ page: 'course', course: upload.course, quarter: upload.quarter }}
                  className="tlink"
                  aria-label={`View ${fileName(upload)} in the gallery`}
                >
                  View
                </GalleryLink>
              )}
            </Status>
            {upload.status === 'question' && (
              <button
                type="button"
                className="btn btn--sm gal-up__answer"
                aria-label={`Answer the question about ${fileName(upload)}, ${upload.course}`}
                onClick={() => onAnswer(upload)}
              >
                Answer
              </button>
            )}
          </Row>
        ))}
      </ul>
      {rows ? !rows.length && !items.length && !arrived.length && <p className="gal-none">What you upload shows up here.</p>
        : failed && <div className="gal-away"><Away failed={failed} again={() => void own.refresh()} /></div>}
    </>
  );
}

function Row({ kind, title, course, quarter, children }: {
  kind: GalleryKind;
  title: string | null;
  course: string;
  quarter: string;
  children: ReactNode;
}) {
  return (
    <li className="gal-up">
      <span className="gal-file__icon" aria-hidden="true">{kind === 'syllabus' ? <Page size={16} /> : <Slide size={17} />}</span>
      <div className="gal-up__main">
        <div className="gal-up__title">{fileName({ kind, title })}</div>
        <div className="gal-up__meta">{course}, {quarterLabel(quarter)}</div>
        {children}
      </div>
    </li>
  );
}

const wrong = <WarnCircle size={13} />;
/** What a newer server says and this page does not know looks like a file that is being worked on. */
const MARKS: Partial<Record<OwnUpload['status'], ReactNode>> = {
  review: <Eye size={13} />,
  question: wrong,
  done: <Check size={13} strokeWidth={2.6} />,
  failed: wrong,
  refused: wrong,
  removed: <Minus size={13} />,
};

/** What there is to say, and after it what one can do. */
function Status({ status, line, children }: { status: OwnUpload['status']; line: string; children?: ReactNode }) {
  return (
    <div className={`gal-up__status gal-up__status--${status}`}>
      {MARKS[status] ?? <Clock size={13} />}
      <span>{line}</span>
      {children}
    </div>
  );
}

function OnItsWay({ item, name, onCancel, onAgain }: { item: QueueItem; name: string; onCancel: () => void; onAgain: () => void }) {
  const percent = Math.floor((item.sent / item.file.size) * 100);
  return (
    <div className={`gal-up__status${item.state === 'stopped' ? ' gal-up__status--failed gal-up__status--stopped' : ''}`}>
      {item.state === 'sending' ? (
        <>
          <span className="gal-progress" role="progressbar" aria-label={`Uploading ${name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
            <span style={{ width: `${percent}%` }} />
          </span>
          <span className="mono">{percent}%</span>
        </>
      ) : (
        <>
          {item.state === 'stopped' ? wrong : <Clock size={13} />}
          <span>{item.problem ?? 'Waiting to upload'}</span>
        </>
      )}
      <span className="gal-up__acts">
        {item.again && <button type="button" className="tlink" aria-label={`Try again to upload ${name}`} onClick={onAgain}>Try again</button>}
        <button type="button" className="tlink gal-up__cancel" aria-label={`Cancel ${name}`} onClick={onCancel}>Cancel</button>
      </span>
    </div>
  );
}
