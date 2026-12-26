/** Where a file belongs: its course, its quarter and who taught it. The upload form has these, and whoever corrects a file. */
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { instructorKey, normalizeCourse } from '@triton/shared';
import { useFocusNext } from '../../hooks/useFocusNext';
import { withName, type PlacementDraft, type PlacementProblems } from '../../lib/gallery/placement';
import { aboutCourse, isEnough, namesLike } from '../../lib/gallery/suggest';
import { Field } from '../Field';
import { Plus, X } from '../icons';
import { QuarterField } from './QuarterField';

/** So long nobody types before anything is asked. */
const PAUSE_MS = 400;

/** Whoever shows these in a form of their own gives it `noValidate`: what is wrong stands under each field. */
export function PlacementFields({ draft, problems, onChange, now }: {
  draft: PlacementDraft;
  problems: PlacementProblems;
  onChange: (draft: PlacementDraft) => void;
  now: Date;
}): JSX.Element {
  const taught = useTaught(draft.course);
  return (
    <>
      <div className="gal-form__pair">
        <Field
          label="Course"
          error={problems.course}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={draft.course}
          onChange={(e) => onChange({ ...draft, course: e.target.value })}
          onBlur={() => {
            const course = normalizeCourse(draft.course);
            if (course && course !== draft.course) onChange({ ...draft, course });
          }}
        />
        <QuarterField value={draft.quarter} problem={problems.quarter} now={now} onChange={(quarter) => onChange({ ...draft, quarter })} />
      </div>
      <Instructors draft={draft} problem={problems.instructors} taught={taught} onChange={onChange} />
    </>
  );
}

const NOBODY: string[] = [];

/** Who taught the course before, once it is whole and nobody types in it any more. */
function useTaught(typed: string): string[] {
  const [taught, setTaught] = useState({ course: '', names: NOBODY });
  const course = normalizeCourse(typed);
  useEffect(() => {
    if (!course) return;
    let live = true;
    const timer = setTimeout(() => {
      void aboutCourse(course).then((r) => { if (live && r.ok) setTaught({ course, names: r.body.instructors }); });
    }, PAUSE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [course, typed]);
  return taught.course === course ? taught.names : NOBODY;
}

/** The names that begin like what stands in the box. Those from before stay until there are others. */
function useNames(typed: string): string[] {
  const [names, setNames] = useState(NOBODY);
  const wanted = isEnough(typed) ? typed.trim() : null;
  useEffect(() => {
    if (wanted === null) {
      setNames(NOBODY);
      return;
    }
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      void namesLike(wanted, ctl.signal).then((found) => { if (!ctl.signal.aborted) setNames(found); });
    }, PAUSE_MS);
    return () => {
      ctl.abort();
      clearTimeout(timer);
    };
  }, [wanted]);
  return wanted === null ? NOBODY : names;
}

function Instructors({ draft, problem, taught, onChange }: {
  draft: PlacementDraft;
  problem?: string;
  /** Who taught the course before. */
  taught: string[];
  onChange: (draft: PlacementDraft) => void;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const { instructors: names, typing } = draft;
  /** What was wrong with the last name that was to be entered, for as long as the names are those it was to join. */
  const [refused, setRefused] = useState<{ why: string; typed: boolean; names: string[] } | null>(null);
  const no = refused?.names === names ? refused : null;
  const wrong = no?.why ?? problem;

  const isDown = (name: string) => names.some((n) => instructorKey(n) === instructorKey(name));
  const offers = taught.filter((name) => !isDown(name));
  const newest = useNames(typing);
  /** Those that a press has begun on. They stay under it when others come before it is over. */
  const [held, setHeld] = useState<string[] | null>(null);
  const found = held ?? newest.filter((name) => !isDown(name));
  const [open, setOpen] = useState(false);
  /** The one the arrow keys have led to; null: what one has typed. */
  const [marked, setMarked] = useState<string | null>(null);
  const listed = open && found.length > 0;
  /** Where it is by now. -1: nowhere, or not among them any more. */
  const at = listed && marked !== null ? found.indexOf(marked) : -1;
  const optionId = (i: number) => `${id}o${i}`;

  // On a phone the keyboard is over the lower half of the page. With the box at the top there is room for the names.
  useLayoutEffect(() => {
    if (!listed) return;
    const { height, offsetTop } = window.visualViewport ?? { height: window.innerHeight, offsetTop: 0 };
    if (box.current!.querySelector('[role="listbox"]')!.getBoundingClientRect().bottom > offsetTop + height) {
      box.current!.scrollIntoView({ block: 'start' });
    }
  }, [listed, found.join()]);

  /** Puts a name down. One from the box leaves it empty. */
  function enter(name: string, typed: boolean): boolean {
    const more = withName(names, name);
    setHeld(null);
    setRefused('problem' in more ? { why: more.problem, typed, names } : null);
    if ('problem' in more) return false;
    onChange({ ...draft, instructors: more.names, typing: typed ? '' : typing });
    setOpen(false);
    return true;
  }

  function close() {
    setHeld(null);
    setOpen(false);
  }

  // The button that was pressed goes with its name.
  const nextDown = useFocusNext(box, '.gal-who__box button', () => input.current!);
  const nextOffer = useFocusNext(box, '.gal-taught button', () => [...box.current!.querySelectorAll<HTMLElement>('.gal-who__box button')].at(-1)!);

  function onKeyDown(e: KeyboardEvent) {
    if (e.nativeEvent.isComposing) return;
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        if (!found.length) return;
        e.preventDefault();
        setOpen(true);
        // Round through the names and the box itself.
        const places = found.length + 1;
        setMarked(found[(at + 1 + (e.key === 'ArrowDown' ? 1 : places - 1)) % places - 1] ?? null);
        break;
      }
      case 'Enter':
        if (at < 0 && !typing.trim()) return; // the form's
        e.preventDefault();
        enter(found[at] ?? typing, true);
        break;
      case 'Escape':
        if (!listed) return;
        e.stopPropagation(); // it closes the names, and no dialog they are in
        close();
    }
  }

  return (
    <div ref={box} className="field gal-who">
      <label className="field__label" htmlFor={id}>Instructor</label>
      <div
        className="gal-who__box"
        onMouseDown={(e) => {
          if (e.target !== e.currentTarget) return;
          e.preventDefault(); // or the focus leaves again
          input.current!.focus();
        }}
      >
        {names.map((name, i) => (
          <span key={name} className="gal-who__one">
            <span>{name}</span>
            <button
              type="button"
              aria-label={`Remove ${name}`}
              onClick={() => {
                setRefused(null);
                onChange({ ...draft, instructors: names.filter((n) => n !== name) });
                nextDown(i);
              }}
            >
              <X size={12} aria-hidden="true" />
            </button>
          </span>
        ))}
        <input
          ref={input}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={listed}
          aria-controls={listed ? `${id}l` : undefined}
          aria-autocomplete="list"
          aria-activedescendant={at < 0 ? undefined : optionId(at)}
          aria-invalid={problem || no?.typed ? true : undefined} // one that was offered is not in here
          aria-describedby={wrong && `${id}p`}
          autoComplete="off"
          autoCapitalize="words"
          spellCheck={false}
          placeholder={names.length ? 'Add another' : 'First and last name'}
          value={typing}
          onChange={(e) => {
            setRefused(null);
            setMarked(null);
            setHeld(null);
            setOpen(true);
            onChange({ ...draft, typing: e.target.value });
          }}
          onKeyDown={onKeyDown}
          onBlur={close}
        />
        {listed && (
          <div id={`${id}l`} className="menu gal-who__list" role="listbox" aria-label="Instructors">
            {found.map((name, i) => (
              <div
                key={name}
                id={optionId(i)}
                role="option"
                aria-selected={i === at}
                className="menu__row"
                onPointerDown={() => setHeld(found)}
                onPointerCancel={() => setHeld(null)} // a finger that scrolls them
                onMouseDown={(e) => e.preventDefault()} // the box keeps the focus
                onClick={() => enter(name, true)}
              >
                {name}
              </div>
            ))}
          </div>
        )}
      </div>
      {wrong && <span id={`${id}p`} className="field__note field__error">{wrong}</span>}
      {offers.length > 0 && (
        <div className="gal-taught">
          <span>Taught it before:</span>
          {offers.map((name, i) => (
            <button
              key={name}
              type="button"
              className="gal-taught__name"
              onClick={() => { if (enter(name, false)) nextOffer(i); }}
            >
              <Plus size={12} aria-hidden="true" /> {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
