/**
 * What people have said is wrong with files: the list, one row for each file, and over an open file what was said of it.
 * The words and the address are strangers', and are shown as text and nothing else.
 */
import { useEffect, useRef, useState } from 'react';
import { useLock } from '../../../hooks/useLock';
import { ask, forget } from '../../../lib/gallery/answers';
import { failedText, monthDay } from '../../../lib/gallery/copy';
import { ownerPost, pressable, QUEUE, type OpenReport, type OwnerQueue, type reportsByFile } from '../../../lib/gallery/owner';
import { useSession } from '../session';
import { FileRow } from './FileRow';

const REASONS: Record<OpenReport['reason'], string> = {
  instructor: 'An instructor wants it taken down',
  wrong: 'Wrong or out of date',
  exam: 'An exam, homework or answers',
  other: 'Something else',
};
/** As long as after another file has been opened: under the pointer may be the button of the next one. */
const CLOSE_LOCK_MS = 1_000;

export function ReportList({ files, open }: { files: ReturnType<typeof reportsByFile>; open: string | null }): JSX.Element | null {
  if (!files.length) return null;
  return (
    <ul className="gal-list" aria-label="Reported files">
      {files.map(({ fileId, file, reports }) => (
        <FileRow
          key={fileId}
          file={file}
          to={{ page: 'review', tab: 'reports', id: fileId }}
          open={fileId === open}
          why={`${REASONS[reports[0]!.reason]}${reports.length > 1 ? `, and ${reports.length - 1} more` : ''}`}
        />
      ))}
    </ul>
  );
}

export function ReportNotes({ id, queue, onDone }: {
  id: string;
  queue: OwnerQueue;
  /** No report about it is open any more. */
  onDone: () => void;
}): JSX.Element {
  const { say, expired, refresh } = useSession();
  const mine = queue.reports.filter((r) => r.fileId === id).sort((a, b) => b.sentOn.localeCompare(a.sentOn));
  const ids = mine.map((r) => r.id);
  const locked = useLock(CLOSE_LOCK_MS, ids.join());
  const [out, setOut] = useState(false);
  const busy = useRef(false);
  const done = useRef(onDone);
  done.current = onDone;
  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);

  if (!mine.length) {
    return (
      <p className="gal-why gal-quiet">
        {queue.reportsTotal > queue.reports.length
          ? `None of the ${queue.reports.length} newest reports is about this file.`
          : 'No open reports about this file.'}
      </p>
    );
  }

  /** Those that are on screen, and no other: one that has come meanwhile has not been read. */
  async function close() {
    if (busy.current) return;
    busy.current = true;
    setOut(true);
    const r = await ownerPost('/reports/close', { ids });
    let left = true;
    if (r.ok) {
      forget('/owner/');
      void refresh();
      say(ids.length === 1 ? 'Report closed.' : `${ids.length} reports closed.`, true);
      const now = await ask<OwnerQueue>(QUEUE);
      left = !now.ok || now.body.reports.some((report) => report.fileId === id);
    } else if (r.status === 401 || r.status === 403) {
      void expired();
    } else {
      say(failedText(r));
    }
    busy.current = false;
    setOut(false);
    if (!left && here.current) done.current();
  }

  return (
    <div className="callout gal-why">
      {mine.map((report) => (
        <div key={report.id} className="gal-report">
          <p className="callout__text">
            <strong>{REASONS[report.reason]}.</strong> Sent {monthDay(report.sentOn)}. Nobody has checked who wrote it.
          </p>
          <p className="gal-quote">{report.message}</p>
          {report.contact && <p className="callout__text">Reply to: {report.contact}</p>}
        </div>
      ))}
      <div className="callout__actions">
        <button type="button" className="btn btn--sm" aria-busy={out || undefined} {...pressable(locked, () => void close())}>
          {mine.length === 1 ? 'Close report' : `Close ${mine.length} reports`}
        </button>
      </div>
    </div>
  );
}
