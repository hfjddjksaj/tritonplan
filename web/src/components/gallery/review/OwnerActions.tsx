/**
 * What the owner can do with a file: its buttons, what is under "⋯", and every dialog that hangs on them. An action is
 * seen through to its end here: it is asked about first where it cannot be taken back, all that it changes is asked for
 * again, what has become of the file is said, and then come its copies elsewhere. Whoever shows this gives it the file's
 * id as its `key`, so that nothing begun with one file is there with the next.
 */
import {
  useEffect, useId, useImperativeHandle, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type Ref,
} from 'react';
import { createPortal } from 'react-dom';
import type { GalleryPlacement } from '@triton/shared';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { usePopup } from '../../../hooks/usePopup';
import { apiPost, type ApiResult } from '../../../lib/cloud/api';
import { ask, forget, hold } from '../../../lib/gallery/answers';
import { failedText, fileName, REFUSED } from '../../../lib/gallery/copy';
import type { FileView } from '../../../lib/gallery/file';
import {
  asksFirst, buttonsFor, CHANGED, QUEUE, stillElsewhere, wentAsAsked, whatHappened,
  type Did, type HeldFile, type OwnerAction, type OwnerQueue,
} from '../../../lib/gallery/owner';
import { Dots } from '../icons';
import { useSession } from '../session';
import { AlsoDialog, elsewhereOf } from './AlsoDialog';
import { ConfirmAction } from './ConfirmAction';
import { MinorsDialog } from './MinorsDialog';
import { MoveDialog } from './MoveDialog';
import '../../../styles/review.css';

/** `remove` is a button of its own only where the file has been taken down. */
const BUTTONS: Record<OwnerAction, { label: string; look?: string; title?: string }> = {
  approve: { label: 'Approve', look: ' btn--primary' },
  restore: { label: 'Put back', look: ' btn--primary' },
  refuse: { label: 'Refuse' },
  hide: { label: 'Hide' },
  block: { label: 'Take down for good', look: ' btn--danger' },
  remove: { label: 'Allow it again', title: 'The same document can be uploaded again. This one stays deleted.' },
  refuse_ban: { label: '' },
  move: { label: '' },
};
/** Under "⋯", with what each one does. */
const ROWS: Partial<Record<OwnerAction, { text: string; note?: string; danger?: boolean }>> = {
  move: { text: 'Change course, quarter or instructor…' },
  hide: { text: 'Hide for now', note: 'Kept out of sight until you put it back' },
  refuse_ban: { text: "Refuse and stop this person's uploads", note: "You aren't told who it is", danger: true },
  block: { text: 'Take down for good', note: 'Deleted, and the same document is turned away', danger: true },
  remove: { text: 'Remove', note: 'Deleted, but it may be uploaded again', danger: true },
};

type Open = { kind: 'confirm'; action: OwnerAction } | { kind: 'move' } | { kind: 'minors' } | { kind: 'also' };
/** An action that has been done while there is still something on screen about it. */
interface Over { action: OwnerAction; did: Did }

/** Whether the list says of a held file what is on screen about it. */
function isAsShown(now: HeldFile, file: FileView, held: HeldFile | undefined): boolean {
  const about = (f: HeldFile | FileView) => [f.course, f.quarter, f.kind, f.title, f.instructors];
  const why = (f: Partial<HeldFile>) => [f.reason ?? null, f.like ?? null, f.question ?? null];
  return JSON.stringify([about(now), why(now)]) === JSON.stringify([about(file), why(held ?? { reason: file.reason })]);
}

export function OwnerActions({ file, held, seen, locked = false, whatToDo, onDone }: {
  file: FileView;
  /** What the list of held files says of it, which has to be on screen: it is what an approval is compared with. */
  held?: HeldFile;
  /** Its pages can be seen. Until then it cannot be approved. */
  seen: boolean;
  /** Nothing can be pressed yet. */
  locked?: boolean;
  /** Opens "What to do" about a file that may show somebody under 18. */
  whatToDo?: Ref<() => void>;
  /** It is done, and nothing is open about it any more. Not called once this has gone from the page. */
  onDone: (action: OwnerAction, did: Did) => void;
}): JSX.Element {
  const { say, refresh, expired } = useSession();
  const phone = useIsMobile();
  const explicit = file.reason === 'explicit' || held?.reason === 'explicit';
  const it = { state: file.state, reason: explicit ? 'explicit' : file.reason };
  const { main, more } = buttonsFor(it, phone);

  const [open, setOpen] = useState<Open | null>(null);
  const [out, setOut] = useState<OwnerAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState<Over | null>(null);
  /** For a second press that comes before the first one is on screen. */
  const busy = useRef(false);
  /** What is on screen now, for an answer that comes later. */
  const now = useRef({ open, onDone });
  now.current = { open, onDone };
  const here = useRef(false);
  /** Lets the file be asked for again. */
  const letGo = useRef<() => void>(() => {});
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      if (!busy.current) letGo.current();
    };
  }, []);
  useImperativeHandle(whatToDo, () => () => setOpen({ kind: 'minors' }), []);

  function show(next: Open | null) {
    setError(null);
    setOpen(next);
  }
  /** All that a decision may have changed. */
  function askAgain() {
    for (const path of ['/owner/', '/courses', '/files/']) forget(path);
    void refresh();
  }

  /** Whether what is on screen still holds, by the list as it is now, for what cannot be taken back once it is sent. */
  async function isStillSo(action: OwnerAction): Promise<ApiResult | boolean> {
    const list = await ask<OwnerQueue>(QUEUE);
    if (!list.ok) return list.status === 404 ? false : list; // there is none for whoever is the owner no longer
    const { held: files, heldTotal } = list.body;
    const row = files.find((f) => f.id === file.id);
    // It may have come after the last one that the list has room for.
    if (!row) return !held && heldTotal > files.length;
    return action === 'approve' ? isAsShown(row, file, held) : row.reason !== 'explicit' || explicit;
  }

  async function send(action: OwnerAction, placement?: GalleryPlacement): Promise<ApiResult | 'changed'> {
    if (file.state === 'held' && action !== 'hide' && action !== 'move') {
      const still = await isStillSo(action);
      if (still !== true) return still || 'changed';
    }
    const r = await apiPost(`/api/gallery/owner/files/${file.id}`, { action, placement });
    return !r.ok && (r.status === 404 || r.status === 409) ? 'changed' : r;
  }

  async function run(action: OwnerAction, placement?: GalleryPlacement): Promise<void> {
    if (busy.current) return;
    busy.current = true;
    setOut(action);
    setError(null);
    // A file that this ends stays on screen for as long as something is asked about it.
    letGo.current = hold(`/files/${file.id}`);
    const r = await send(action, placement);
    busy.current = false;
    setOut(null);

    const still = here.current;
    const tell = (text: string, tick = false) => say(still ? text : `${fileName(file)}, ${file.course}: ${text}`, tick);
    if (r === 'changed') {
      show(null);
      askAgain();
      letGo.current();
      return tell(CHANGED);
    }
    if (!r.ok) {
      letGo.current();
      if (r.status === 401 || r.status === 403) {
        show(null); // the account finds out, and asks in a dialog of its own
        return void expired();
      }
      const text = REFUSED.get(r.error) ?? failedText(r);
      return still && now.current.open ? setError(text) : tell(text);
    }

    const did = r.body as Did;
    const copies = elsewhereOf(did);
    askAgain();
    const line = whatHappened(action, did);
    if (!still) {
      letGo.current();
      return tell(copies.length ? `${line} ${stillElsewhere(action, file.kind, copies.length).fact}` : line, wentAsAsked(action, did));
    }
    // Of these two the dialog with the copies says what was done, and the line would lie over its buttons on a phone.
    if (!copies.length || (action !== 'hide' && action !== 'block')) tell(line, wentAsAsked(action, did));
    const done = { action, did };
    setOver(done);
    // There the report comes next. The copies come after it is closed.
    if (now.current.open?.kind !== 'minors') goOn(done);
  }

  /** From what was done to its copies, and with none of them, or after them, to whoever shows the file. */
  function goOn(done: Over) {
    if (elsewhereOf(done.did).length && now.current.open?.kind !== 'also') return show({ kind: 'also' });
    show(null);
    setOver(null);
    now.current.onDone(done.action, done.did);
    // Not before whoever shows it has gone on to another: it would be asked for once more, and not be found.
    setTimeout(letGo.current);
  }
  const close = () => (over ? goOn(over) : show(null));

  function press(action: OwnerAction) {
    if (action === 'move') show({ kind: 'move' });
    else if (asksFirst(action, it)) show({ kind: 'confirm', action });
    else void run(action);
  }

  const buttons = main.map((action) => {
    const { label, look = '', title } = BUTTONS[action];
    return (
      <button
        key={action}
        type="button"
        className={`btn${phone ? '' : ' btn--sm'}${look}`}
        title={title}
        aria-busy={out === action || undefined}
        disabled={locked || (out !== null && out !== action) || (action === 'approve' && explicit && !seen)}
        onClick={(e) => {
          e.currentTarget.focus(); // before the others go off
          press(action);
        }}
      >
        {label}
      </button>
    );
  });
  const menu = more.length > 0 && (
    <More actions={more} phone={phone} busy={out !== null && more.includes(out)} disabled={locked || (out !== null && !more.includes(out))} onPick={press} />
  );

  function dialog() {
    switch (open?.kind) {
      case 'confirm':
        return <ConfirmAction key={open.action} action={open.action} explicit={explicit} out={out} error={error} onAct={(a) => void run(a)} onClose={close} />;
      case 'move':
        return <MoveDialog file={file} busy={out !== null} error={error} onSave={(to) => void run('move', to)} onClose={close} />;
      case 'minors':
        return <MinorsDialog hidden={over !== null || file.state === 'hidden'} busy={out !== null} error={error} onHide={() => void run('hide')} onClose={close} />;
      case 'also':
        return over && (
          <AlsoDialog action={over.action} kind={file.kind} files={elsewhereOf(over.did)} explicit={explicit} onChanged={askAgain} onClose={close} />
        );
      default:
        return null;
    }
  }

  return (
    <>
      <div className="gal-acts">{!phone && buttons}{menu}</div>
      {phone && buttons.length > 0 && <div className="gal-foot" data-buttons={buttons.length}>{buttons}</div>}
      {dialog()}
    </>
  );
}

const MENU_WIDTH = 276;
const rowsOf = (list: HTMLElement) => [...list.querySelectorAll<HTMLElement>('[role="menuitem"]')];

/** The button "⋯" and what is under it. */
function More({ actions, phone, busy, disabled, onPick }: {
  actions: OwnerAction[];
  phone: boolean;
  /** The request of one of them is out. */
  busy: boolean;
  disabled: boolean;
  onPick: (action: OwnerAction) => void;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const { open, setOpen, close, ready, style, onKey } = usePopup(button, list, MENU_WIDTH, 'end');
  useEffect(() => {
    if (ready) rowsOf(list.current!)[0]!.focus();
  }, [ready]);

  function onListKey(e: ReactKeyboardEvent) {
    const rows = rowsOf(list.current!);
    const at = rows.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: rows.length - 1 }[e.key];
    if (to === undefined) return onKey(e);
    e.preventDefault();
    rows[Math.max(0, Math.min(rows.length - 1, to))]!.focus();
  }

  const danger = actions.findIndex((action) => ROWS[action]!.danger);
  return (
    <>
      <button
        ref={button}
        type="button"
        className={`btn ${phone ? 'btn--ghost gal-bar__back' : 'btn--sm btn--icon'}`}
        aria-label="More"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-busy={busy || undefined}
        disabled={disabled}
        onClick={() => { if (!busy) setOpen((o) => !o); }}
        onKeyDown={(e) => { if (open) onKey(e); }}
      >
        <Dots size={phone ? 18 : 15} />
      </button>
      {open && createPortal(
        <div ref={list} id={id} className="menu msel__list gal-moremenu" role="menu" aria-label="More" style={style} onKeyDown={onListKey}>
          {actions.map((action, i) => {
            const { text, note, danger: red } = ROWS[action]!;
            return (
              <div key={action} role="none">
                {i === danger && i > 0 && <div className="menu__div" role="separator" />}
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className={`menu__row${red ? ' menu__row--danger' : ''}`}
                  onClick={() => {
                    close();
                    onPick(action);
                  }}
                >
                  <span className="gal-moremenu__text">
                    <span>{text}</span>
                    {note && <span className="gal-moremenu__note">{note}</span>}
                  </span>
                </button>
              </div>
            );
          })}
        </div>,
        document.body,
      )}
    </>
  );
}
