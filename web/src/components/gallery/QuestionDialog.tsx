/**
 * Where a document says something else than its labels, its sender is asked: all of it in one dialog, a choice of two
 * for each. When something else is wrong too, the whole form. What the server will not take leaves all of it as it is.
 */
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { cleanInstructor, instructorKey, quarterLabel, type GalleryPlacement } from '@triton/shared';
import { apiDelete, apiPost, type ApiResult } from '../../lib/cloud/api';
import type { Failed } from '../../lib/gallery/answers';
import { failedText, NEW_COURSE, NO_NAME, REFUSED } from '../../lib/gallery/copy';
import { readTitle } from '../../lib/gallery/file-check';
import type { OwnUpload } from '../../lib/gallery/own-uploads';
import { readDraft, type PlacementDraft, type PlacementProblems } from '../../lib/gallery/placement';
import { Dialog } from '../Dialog';
import { Field, Message } from '../Field';
import { Choices } from './Choices';
import { PlacementFields } from './PlacementFields';
import { useSession } from './session';

/** The file is not asked about any more: answered or taken back from elsewhere, or gone. */
const isOver = ({ status, error }: Failed) => status === 404 || error === 'not_asking' || error === 'already_uploaded';

/** Which of the two they chose for a part; `name`: what to do about the instructor who is not in the document. */
interface Picks { quarter?: 'mine' | 'said'; course?: 'mine' | 'said'; name?: 'right' | 'change' }
/** What an answer is made of, as it stands in the whole form. */
type Parts = PlacementDraft & { title: string };

/** Whether of these names no other is changed than `missing`: gone, or one in its place. */
function isAbout(missing: string, before: string[], { instructors, typing }: PlacementDraft): boolean {
  const keys = [...instructors, ...(typing.trim() ? [cleanInstructor(typing) ?? typing] : [])].map(instructorKey);
  const were = before.map(instructorKey);
  const asked = instructorKey(missing);
  const added = keys.filter((key) => !were.includes(key)).length;
  return were.every((key) => key === asked || keys.includes(key)) && added <= (keys.includes(asked) ? 0 : 1);
}

export function QuestionDialog({ upload, onDone, onClose }: {
  upload: OwnUpload;
  /** There is nothing left to ask. */
  onDone: () => void;
  onClose: () => void;
}): JSX.Element {
  const { expired } = useSession();
  const { quarter, course, instructor } = upload.question ?? {};
  const slides = upload.kind === 'slides';
  /** A question this page knows nothing about is answered in the whole form. */
  const two = Boolean(quarter || course || instructor);

  const [view, setView] = useState<'two' | 'whole'>(two ? 'two' : 'whole');
  const [picks, setPicks] = useState<Picks>({});
  /** The name in place of the one that was not found. */
  const [name, setName] = useState('');
  /** What has been changed in the whole form: only the parts that differ from what was entered or chosen. */
  const [edits, setEdits] = useState<Partial<Parts>>({});
  /** Pressed with something missing in this view. From then on that is said, until nothing is. */
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The answer whose course nobody has had. */
  const [doubt, setDoubt] = useState<GalleryPlacement | null>(null);
  /** Whose request is out. The ref is for a second press that comes before this is on screen. */
  const [out, setOut] = useState<'save' | 'delete' | null>(null);
  const busy = useRef(false);
  const saving = useRef<HTMLButtonElement>(null);
  const form = useRef<HTMLFormElement>(null);

  const chosenName = picks.name === 'change' ? cleanInstructor(name) : null;
  // The same array from one time to the next: what the form says about its names lasts as long as they do.
  const instructors = useMemo(() => {
    if (!chosenName) return upload.instructors;
    const all = upload.instructors.map((n) => (instructorKey(n) === instructorKey(instructor!.missing) ? chosenName : n));
    // The new name may be one that is there already.
    return all.filter((n, i) => all.findIndex((m) => instructorKey(m) === instructorKey(n)) === i);
  }, [chosenName]);
  // What was entered, with what has been chosen in the place of it. Over that, what was changed in the whole form.
  const base: Parts = {
    course: picks.course === 'said' ? course!.said : upload.course,
    quarter: picks.quarter === 'said' ? quarter!.said : upload.quarter,
    instructors,
    typing: '',
    title: upload.title ?? '',
  };
  const draft: Parts = { ...base, ...edits };
  const { title } = draft;

  // A choice about a part that has since been changed is not shown: what is shown as chosen is what Save sends.
  const shown: Picks = {
    quarter: 'quarter' in edits ? undefined : picks.quarter,
    course: 'course' in edits ? undefined : picks.course,
    name: 'instructors' in edits || 'typing' in edits ? undefined : picks.name,
  };
  const ready = (!quarter || shown.quarter) && (!course || shown.course) && (!instructor || shown.name);
  const noName = view === 'two' && shown.name === 'change' && !chosenName;
  /** A change that the questions have no place for, or that an answer to them would undo. While there is one there is no way back to them. */
  const asked = [quarter && 'quarter', course && 'course', ...(instructor ? ['instructors', 'typing'] : [])];
  const unseen = Object.keys(edits).some((part) => !asked.includes(part))
    || Boolean(instructor && !isAbout(instructor.missing, upload.instructors, draft));

  function change(to: Partial<Parts>) {
    setError(null);
    const all = Object.entries({ ...draft, ...to }) as [keyof Parts, unknown][];
    setEdits(Object.fromEntries(all.filter(([part, value]) => JSON.stringify(value) !== JSON.stringify(base[part]))));
  }

  /** What is to be sent, or what is missing in it. */
  function read(): GalleryPlacement | { problems: PlacementProblems & { title?: string } } {
    const place = readDraft(draft, new Date());
    const named = slides ? readTitle(title) : { title: null };
    if ('problems' in place || 'problem' in named) {
      return { problems: { ...('problems' in place && place.problems), ...('problem' in named && { title: named.problem }) } };
    }
    return { ...place, kind: upload.kind, title: named.title };
  }
  const now = tried ? read() : null;
  const problems = now && 'problems' in now ? now.problems : {};

  /** `said`: that the course is right has just been said. */
  async function send(from: HTMLElement, placement: GalleryPlacement, said = false): Promise<void> {
    // The course it has was confirmed when the file was sent.
    const sure = said || placement.course === upload.course;
    const body = { ...placement, ...(sure && { newCourse: true }) };
    await call('save', from, () => apiPost(`/api/gallery/uploads/${upload.id}/answer`, body), placement);
  }

  /** `from`: the button that stands for the request while it is out, Save or Yes for `save`. */
  async function call(what: 'save' | 'delete', from: HTMLElement, request: () => Promise<ApiResult>, placement?: GalleryPlacement): Promise<void> {
    if (busy.current) return;
    busy.current = true;
    from.focus(); // before whatever had the focus goes off
    setOut(what);
    setError(null);
    const r = await request();
    busy.current = false;
    setOut(null);
    if (r.ok || isOver(r)) return onDone();
    if (r.error === 'unknown_course' && placement) return setDoubt(placement);
    if (r.status === 401 || (r.status === 403 && r.error !== 'uploads_off')) {
      onClose(); // the account finds out, and asks in a dialog of its own
      return void expired();
    }
    setError(REFUSED.get(r.error) ?? failedText(r));
  }

  function save(e: FormEvent) {
    e.preventDefault();
    if (view === 'two') {
      if (!ready) return;
      // Its own field says so.
      if (noName) return showWrong();
    }
    const answer = read();
    if (!('problems' in answer)) return void send(saving.current!, answer);
    if (view === 'two') return setError(Object.values(answer.problems)[0]!);
    showWrong();
  }

  function showWrong() {
    flushSync(() => setTried(true));
    form.current!.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }

  function turn(to: 'two' | 'whole') {
    setTried(false);
    setError(null);
    setView(to);
  }

  /** What is chosen here counts over what was typed about the same in the whole form. */
  function choose(part: keyof Picks, value: string) {
    setError(null);
    setPicks({ ...picks, [part]: value });
    const rest = { ...edits };
    for (const key of part === 'name' ? (['instructors', 'typing'] as const) : [part]) delete rest[key];
    setEdits(rest);
  }

  if (doubt) {
    const heading = `Is ${doubt.course} right?`;
    return (
      // Another dialog, so that the focus goes to it and it is read out.
      <Dialog
        key="doubt"
        label={heading}
        className="gal-wide gal-question"
        title={heading}
        meta={NEW_COURSE}
        busy={out !== null}
        onClose={onClose}
      >
        {error && <Message tone="error">{error}</Message>}
        <div className="mappop__actions">
          <button
            type="button"
            className="btn btn--primary"
            aria-busy={out !== null || undefined}
            onClick={(e) => void send(e.currentTarget, doubt, true)}
          >
            Yes, save
          </button>
          <button
            type="button"
            className="btn"
            disabled={out !== null}
            onClick={() => {
              flushSync(() => {
                setDoubt(null);
                turn('whole');
              });
              form.current!.querySelector('input')!.focus();
            }}
          >
            Change it
          </button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      key={view}
      label="Is this right?"
      className="gal-wide gal-question"
      title="Is this right?"
      meta={view === 'whole'
        ? "Change whatever is wrong, then save."
        : `Your ${upload.course} ${slides ? `slides, ${upload.title}, say` : 'syllabus says'} something different from what you entered.`}
      busy={out !== null}
      onClose={onClose}
    >
      <form ref={form} noValidate onSubmit={save}>
        {/* What would be dropped while a request is out cannot be touched until it is back. */}
        <fieldset disabled={out !== null}>
        {view === 'two' ? (
          <>
            {quarter && (
              <Choices
                label="Quarter"
                rows={[['mine', quarterLabel(upload.quarter), 'you entered this'], ['said', quarterLabel(quarter.said), 'the document says this']]}
                value={shown.quarter ?? null}
                onChange={(v) => choose('quarter', v)}
              />
            )}
            {course && (
              <Choices
                label="Course"
                rows={[['mine', upload.course, 'you entered this'], ['said', course.said, 'the document says this']]}
                value={shown.course ?? null}
                onChange={(v) => choose('course', v)}
              />
            )}
            {instructor && (
              <Choices
                label="Instructor"
                lead={`We couldn't find ${instructor.missing} in the document.`}
                rows={[['right', 'The name is right'], ['change', 'Change the name']]}
                value={shown.name ?? null}
                onChange={(v) => choose('name', v)}
              />
            )}
            {shown.name === 'change' && (
              <div className="fields">
                <Field
                  label="Instructor's name"
                  error={tried && noName ? NO_NAME : undefined}
                  autoComplete="off"
                  autoCapitalize="words"
                  spellCheck={false}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            )}
          </>
        ) : (
          <div className="fields">
            <PlacementFields draft={draft} problems={problems} now={new Date()} onChange={change} />
            {slides && <Field label="Title" error={problems.title} value={title} onChange={(e) => change({ title: e.target.value })} />}
          </div>
        )}
        </fieldset>
        {error && <Message tone="error">{error}</Message>}
        <div className="mappop__actions gal-ask__acts">
          <button
            ref={saving}
            type="submit"
            className="btn btn--primary"
            aria-busy={out === 'save' || undefined}
            disabled={(view === 'two' && !ready) || out === 'delete'}
          >
            Save
          </button>
          {two && (view === 'two' || !unseen) && (
            <button type="button" className="tlink" disabled={out !== null} onClick={() => turn(view === 'two' ? 'whole' : 'two')}>
              {view === 'two' ? 'Something else is wrong' : 'Back to the questions'}
            </button>
          )}
        </div>
      </form>
      {view === 'whole' && (
        <div className="mappop__foot">
          <button
            type="button"
            className="tlink tlink--danger"
            aria-busy={out === 'delete' || undefined}
            disabled={out === 'save'}
            onClick={(e) => void call('delete', e.currentTarget, () => apiDelete(`/api/gallery/uploads/${upload.id}`, {}))}
          >
            Don't add this file
          </button>
        </div>
      )}
    </Dialog>
  );
}
