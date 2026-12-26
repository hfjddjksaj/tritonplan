/**
 * The owner's part of a file's own page: in the place of Report the file's state and what can be done with it, and over its
 * pages why it is held. It loads by itself, so that nobody else takes any of it along.
 */
import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { useFile } from '../../../lib/gallery/file';
import { fileFrom, fileName } from '../../../lib/gallery/copy';
import { whatHappened } from '../../../lib/gallery/owner';
import { useOwned } from './owned';
import { OwnerActions } from './OwnerActions';
import { StatePill } from './StatePill';
import { WholeLabel } from './WholeLabel';
import { WhyHeld } from './WhyHeld';
import type { OwnerFileProps } from '../FilePage';

export default function OwnerFile({ id, opened, slot, pillSlot, jump, of, onAllow, onEnded }: OwnerFileProps): JSX.Element | null {
  const owned = useOwned(id, opened);
  const whatToDo = useRef<() => void>(null);
  const allowed = owned && !owned.withheld ? of : null;
  useLayoutEffect(() => onAllow(allowed), [allowed, onAllow]);
  if (!owned) return null;
  const { state } = owned.file;
  const pill = state && <StatePill state={state} />;
  return (
    <>
      {pillSlot === undefined ? pill : pillSlot && createPortal(pill, pillSlot)}
      <OwnerActions
        owned={owned}
        whatToDo={whatToDo}
        onDone={(action, did) => {
          // Only where there is no file any more.
          const ended = [null, 'blocked', 'refused', 'failed', 'merged'].includes(did.state);
          if (ended) onEnded(whatHappened(action, did));
        }}
      />
      {slot && createPortal(
        <>
          <WholeLabel name={fileName(owned.file)} from={fileFrom(owned.file)} />
          <WhyHeld owned={owned} onShow={() => jump.current?.(1)} onWhatToDo={() => whatToDo.current!()} />
        </>,
        slot,
      )}
    </>
  );
}
