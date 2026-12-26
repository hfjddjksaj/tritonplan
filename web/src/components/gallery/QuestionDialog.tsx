/**
 * Where a document says something else than its labels, its sender is asked: all of it in one dialog, a choice of two
 * for each. When something else is wrong too, the whole form. What the server will not take leaves all of it as it is.
 */
import { useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { cleanInstructor, instructorKey, quarterLabel, type GalleryPlacement } from '@triton/shared';
import { apiDelete, apiPost, type ApiResult } from '../../lib/cloud/api';
import type { Failed } from '../../lib/gallery/answers';
import {
  failedText, NO_COURSE, NO_NAME, NO_QUARTER, NO_TITLE, TITLE_TOO_LONG, UPLOADS_OFF,
} from '../../lib/gallery/copy';
import { readTitle } from '../../lib/gallery/file-check';
import type { OwnUpload } from '../../lib/gallery/own-uploads';
import { readDraft, type PlacementDraft, type PlacementProblems } from '../../lib/gallery/placement';
import { Dialog } from '../Dialog';
import { Field, Message } from '../Field';
import { Choices } from './Choices';
import { PlacementFields } from './PlacementFields';
import { useSession } from './session';

/** What the server says of a part that will not do, in the words the form has for it. */
const REFUSED = new Map([
  ['bad_course', NO_COURSE],
  ['bad_quarter', NO_QUARTER],
  ['bad_instructor', NO_NAME],
  ['title_required', NO_TITLE],
  ['bad_title', TITLE_TOO_LONG],
  ['uploads_off', UPLOADS_OFF],
]);
/** The file is not asked about any more: answered or taken back from elsewhere, or gone. */
const isOver = ({ status, error }: Failed) => status === 404 || error === 'not_asking' || error === 'already_uploaded';

/** Which of the two they chose for a part; `name`: what to do about the instructor who is not in the document. */
interface Picks { quarter?: 'mine' | 'said'; course?: 'mine' | 'said'; name?: 'right' | 'change' }
type Edits = Partial<PlacementDraft & { title: string }>;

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
  /** What has been changed in the whole form. */
  const [edits, setEdits] = useState<Edits>({});
  /** Pressed with something missing in this view. From then on that is said, until nothing is. */
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The answer whose course nobody has had. */
  const [doubt, setDoubt] = useState<GalleryPlacement | null>(null);
  const busy = useRef(false);
  const form = useRef<HTMLFormElement>(null);

  // What was entered, with what has been chosen in the place of it.
  const chosenName = picks.name === 'change' ? cleanInstructor(name) : null;
  const draft: PlacementDraft = {
    course: picks.course === 'said' ? course!.said : upload.course,
    quarter: picks.quarter === 'said' ? quarter!.said : upload.quarter,
    instructors: chosenName
      ? upload.instructors.map((n) => (instructorKey(n) === instructorKey(instructor!.missing) ? chosenName : n))
      : upload.instructors,
    typing: '',
    ...edits,
  };
  const title = edits.title ?? upload.title ?? '';

  const ready = (!quarter || picks.quarter) && (!course || picks.course) && (!instructor || picks.name);
  const noName = view === 'two' && picks.name === 'change' && !chosenName;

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
  async function send(placement: GalleryPlacement, said = false): Promise<void> {
    // The course it has was confirmed when the file was sent.
    const sure = said || placement.course === upload.course;
    await call(() => apiPost(`/api/gallery/uploads/${upload.id}/answer`, { ...placement, ...(sure && { newCourse: true }) }), placement);
  }

  async function call(request: () => Promise<ApiResult>, placement?: GalleryPlacement): Promise<void> {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    const r = await request();
    busy.current = false;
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
      if (noName) return setTried(true);
    }
    const answer = read();
    if (!('problems' in answer)) return void send(answer);
    if (view === 'two') return setError(Object.values(answer.problems)[0]!);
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
    const { [part === 'name' ? 'instructors' : part]: _, ...rest } = edits;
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
        meta="We haven't seen this course before. Files go under exactly this code."
        onClose={onClose}
      >
        {error && <Message tone="error">{error}</Message>}
        <div className="mappop__actions">
          <button type="button" className="btn btn--primary" onClick={() => void send(doubt, true)}>Yes, save</button>
          <button
            type="button"
            className="btn"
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
      onClose={onClose}
    >
      <form ref={form} noValidate onSubmit={save}>
        {view === 'two' ? (
          <>
            {quarter && (
              <Choices
                label="Quarter"
                rows={[['mine', quarterLabel(upload.quarter), 'you entered this'], ['said', quarterLabel(quarter.said), 'the document says this']]}
                value={picks.quarter ?? null}
                onChange={(v) => choose('quarter', v)}
              />
            )}
            {course && (
              <Choices
                label="Course"
                rows={[['mine', upload.course, 'you entered this'], ['said', course.said, 'the document says this']]}
                value={picks.course ?? null}
                onChange={(v) => choose('course', v)}
              />
            )}
            {instructor && (
              <Choices
                label="Instructor"
                lead={`We couldn't find ${instructor.missing} in the document.`}
                rows={[['right', 'The name is right'], ['change', 'Change the name']]}
                value={picks.name ?? null}
                onChange={(v) => choose('name', v)}
              />
            )}
            {picks.name === 'change' && (
              <div className="fields">
                <Field
                  label="Instructor's name"
                  error={tried && noName ? NO_NAME : undefined}
                  autoComplete="off"
                  autoCapitalize="words"
                  spellCheck={false}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    const { instructors: _, ...rest } = edits;
                    setEdits(rest);
                  }}
                />
              </div>
            )}
          </>
        ) : (
          <div className="fields">
            <PlacementFields
              draft={draft}
              problems={problems}
              now={new Date()}
              onChange={(d) => {
                setError(null);
                setEdits({ ...edits, ...d });
              }}
            />
            {slides && <Field label="Title" error={problems.title} value={title} onChange={(e) => setEdits({ ...edits, title: e.target.value })} />}
          </div>
        )}
        {error && <Message tone="error">{error}</Message>}
        <div className="mappop__actions gal-ask__acts">
          <button type="submit" className="btn btn--primary" disabled={view === 'two' && !ready}>Save</button>
          {two && (
            <button type="button" className="tlink" onClick={() => turn(view === 'two' ? 'whole' : 'two')}>
              {view === 'two' ? 'Something else is wrong' : 'Back to the questions'}
            </button>
          )}
        </div>
      </form>
      {view === 'whole' && (
        <div className="mappop__foot">
          <button type="button" className="tlink tlink--danger" onClick={() => void call(() => apiDelete(`/api/gallery/uploads/${upload.id}`, {}))}>
            Don't add this file
          </button>
        </div>
      )}
    </Dialog>
  );
}
