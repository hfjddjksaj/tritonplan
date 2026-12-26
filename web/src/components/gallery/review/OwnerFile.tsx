/**
 * The owner's part of a file's own page: in the place of Report the file's state and what can be done with it, and over its
 * pages why it is held. It loads by itself, so that nobody else takes any of it along.
 */
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { useFile } from '../../../lib/gallery/file';
import { whatHappened } from '../../../lib/gallery/owner';
import { useOwned } from './owned';
import { OwnerActions } from './OwnerActions';
import { StatePill } from './StatePill';
import { WhyHeld } from './WhyHeld';
import type { OwnerFileProps } from '../FilePage';

export default function OwnerFile({ id, opened, slot, jump, of, onAllow, onEnded }: OwnerFileProps): JSX.Element | null {
  const owned = useOwned(id, opened);
  const whatToDo = useRef<() => void>(null);
  const allowed = owned && !owned.withheld ? of : null;
  useLayoutEffect(() => onAllow(allowed), [allowed, onAllow]);
  if (!owned) return null;
  const { state } = owned.file;
  return (
    <>
      {state && <StatePill state={state} />}
      <OwnerActions
        owned={owned}
        whatToDo={whatToDo}
        onDone={(action, did) => {
          // Only where there is no file any more.
          if (did.state !== 'shown' && did.state !== 'hidden' && did.state !== 'held') onEnded(whatHappened(action, did));
        }}
      />
      {slot && createPortal(
        <WhyHeld owned={owned} onShow={() => (jump as RefObject<(n: number) => void>).current?.(1)} onWhatToDo={() => whatToDo.current!()} />,
        slot,
      )}
    </>
  );
}
