/**
 * Every file by the state it is in: where the owner finds again what they have hidden, and sees what they have ended. Of
 * one that has been ended the server says nothing by itself, so what there is of it is its row here.
 */
import { useEffect, useMemo, useState } from 'react';
import { useAnswer, type Failed } from '../../../lib/gallery/answers';
import { monthDay } from '../../../lib/gallery/copy';
import type { FileView } from '../../../lib/gallery/file';
import { filesIn, type FilesByState, type ListedState } from '../../../lib/gallery/owner';
import { MenuSelect } from '../../MenuSelect';
import { Away } from '../Home';
import { FileRow } from './FileRow';
import { STATES } from './StatePill';

const LISTS: Record<ListedState, { since: string; none: string }> = {
  shown: { since: 'In the gallery since', none: 'Nothing is in the gallery.' },
  hidden: { since: 'Hidden', none: 'No files are hidden.' },
  blocked: { since: 'Taken down', none: 'No files have been taken down.' },
  refused: { since: 'Refused', none: 'No files have been refused.' },
};
const number = (n: number) => n.toLocaleString('en-US');

export function StatePick({ state, onState }: { state: ListedState; onState: (state: ListedState) => void }): JSX.Element {
  const { value } = useAnswer<FilesByState>(filesIn(state));
  // They stay while the list of another state is on its way.
  const [totals, setTotals] = useState(value?.totals);
  useEffect(() => {
    if (value) setTotals(value.totals);
  }, [value]);
  return (
    <div className="gal-states__pick">
      <MenuSelect
        fill
        label="Which files"
        value={state}
        options={(Object.keys(LISTS) as ListedState[]).map((one) => ({
          value: one, label: STATES[one][0], count: totals && number(totals[one]),
        }))}
        onChange={(to) => onState(to as ListedState)}
      />
    </div>
  );
}

export function FileList({ state, open }: { state: ListedState; open: string | null }): JSX.Element | null {
  const { value, failed, again } = useAnswer<FilesByState>(filesIn(state));
  if (!value) return failed && failed.status !== 401 && failed.status !== 403 ? <Away failed={failed} again={again} /> : null;
  const { files, totals } = value;
  const { since, none } = LISTS[state];
  if (!files.length) return <p className="gal-none">{none}</p>;
  return (
    <>
      <ul className="gal-list" aria-label="Files">
        {files.map((file) => (
          <FileRow
            key={file.id}
            file={file}
            to={{ page: 'review', tab: 'files', id: file.id }}
            open={file.id === open}
            why={`${since} ${monthDay(file.changedOn)}`}
            calm
          />
        ))}
      </ul>
      {totals[state] > files.length && <p className="gal-none">The {number(files.length)} newest of {number(totals[state])}.</p>}
    </>
  );
}

/**
 * A file that the server no longer answers for, from the list of those taken down or refused. `wanted`: it does not.
 * `settled`: without a `file`, there is none in either, or `failed` says why that is not known.
 */
export function useEnded(id: string, wanted: boolean): {
  file: FileView | null; settled: boolean; failed: Failed | null; again(): void;
} {
  const blocked = useAnswer<FilesByState>(wanted ? filesIn('blocked') : null);
  const refused = useAnswer<FilesByState>(wanted ? filesIn('refused') : null);
  const taken = blocked.value?.files.find((f) => f.id === id);
  const row = taken ?? refused.value?.files.find((f) => f.id === id);
  const state = taken ? 'blocked' as const : 'refused' as const;
  const file = useMemo(
    (): FileView | null => (row ? { ...row, pages: row.pages ?? 0, sizes: [], state } : null),
    [row, state],
  );
  // A list from before may not have it yet.
  const settled = [blocked, refused].every((list) => list.current || list.anew || list.failed !== null);
  return {
    file: wanted ? file : null,
    settled,
    failed: row ? null : blocked.failed ?? refused.failed,
    again: () => {
      blocked.again();
      refused.again();
    },
  };
}
