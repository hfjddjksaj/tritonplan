/** Adding a syllabus or slides, and what became of those one has added. Side by side, or on a phone a page each. */
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { normalizeCourse, type GalleryKind, type GalleryPlacement } from '@triton/shared';
import type { Failed } from '../../lib/gallery/answers';
import { failedText, NO_FILE, pageTitle } from '../../lib/gallery/copy';
import { readTitle } from '../../lib/gallery/file-check';
import { GalleryLink, go, PageHeading, useTitle } from '../../lib/gallery/nav';
import type { OwnUpload } from '../../lib/gallery/own-uploads';
import { readDraft, type PlacementProblems } from '../../lib/gallery/placement';
import { aboutCourse } from '../../lib/gallery/suggest';
import { pluralize } from '../../lib/format';
import { Dialog } from '../Dialog';
import { Message } from '../Field';
import { ChevronRight } from '../icons';
import { FilesField } from './FilesField';
import { ChevronLeft, Page, Slide } from './icons';
import { OwnUploads } from './OwnUploads';
import { PlacementFields } from './PlacementFields';
import { useDesk, useQuestions, useSession, type UploadForm } from './session';

/** Without a session, or without the right to be here: the account finds out, and the page stands behind what it then asks. */
const isShut = (failed: Failed | null) => failed?.status === 401 || failed?.status === 403;

/** Opens the question about a file. There is nothing to answer it with yet. */
function answer(_upload: OwnUpload): void {}

export function UploadPage({ at, phone }: { at: 'upload' | 'uploads'; phone: boolean }): JSX.Element {
  const { access, expired } = useSession();
  const { own } = useDesk();
  /** On a phone the list has a page of its own, and opening that is asking for it. */
  const alone = phone && at === 'uploads';
  useTitle(pageTitle(at === 'upload' ? { page: 'upload', course: null } : { page: 'uploads' }));

  useEffect(() => {
    if (!access) return;
    let here = true;
    queueMicrotask(() => { if (here) void own.refresh(); }); // once, also where StrictMode does everything twice
    return () => { here = false; };
  }, [access, own, alone]);
  const failed = useSyncExternalStore(own.subscribe, own.failed);
  useEffect(() => {
    if (isShut(failed)) void expired();
  }, [failed]);

  // The browser opens a file or a link that is dropped anywhere on a page, in the place of the page.
  useEffect(() => {
    const keep = (e: DragEvent) => {
      if (e.defaultPrevented || !e.dataTransfer) return;
      // Links and words can go into a text box.
      if (!e.dataTransfer.types.includes('Files') && (e.target as Element).closest?.('input, textarea')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'none';
    };
    window.addEventListener('dragover', keep);
    window.addEventListener('drop', keep);
    return () => {
      window.removeEventListener('dragover', keep);
      window.removeEventListener('drop', keep);
    };
  }, []);

  /** What is new in the list is at its top. */
  const list = useRef<HTMLDivElement>(null);
  const onSent = () => {
    if (phone) go({ page: 'uploads' });
    else list.current!.scrollTop = 0;
  };

  if (alone) {
    return (
      <main className="gal-main gal-main--plain">
        <GalleryLink to={{ page: 'upload', course: null }} className="gal-back"><ChevronLeft size={15} /> New upload</GalleryLink>
        <PageHeading className="gal-title">Your uploads</PageHeading>
        <OwnUploads onAnswer={answer} />
      </main>
    );
  }
  const form = (
    <div className="gal-sheet">
      {at === 'upload'
        ? <PageHeading className="gal-title">Upload a syllabus or slides</PageHeading>
        : <h2 className="gal-title">Upload a syllabus or slides</h2>}
      <Form phone={phone} onSent={onSent} />
    </div>
  );
  if (phone) return <main className="gal-main"><ToOwnUploads />{form}</main>;
  return (
    <>
      <aside className="rail gal-rail" aria-label="Your uploads">
        <div className="rail__head">
          <div className="rail__title-row">
            {at === 'uploads' ? <PageHeading className="rail__title">Your uploads</PageHeading> : <h2 className="rail__title">Your uploads</h2>}
            <span className="rail__count">last 30 days</span>
          </div>
        </div>
        <div ref={list} className="rail__scroll"><OwnUploads onAnswer={answer} /></div>
      </aside>
      <main className="gal-main">{form}</main>
    </>
  );
}

/** The way from the form to one's own uploads, where they are not beside it. */
function ToOwnUploads() {
  const questions = useQuestions();
  return (
    <GalleryLink to={{ page: 'uploads' }} className="prow gal-own">
      <span className="gal-own__label">Your uploads</span>
      {questions > 0 && <span className="pill pill--gold">{questions} {pluralize(questions, 'question')}</span>}
      <ChevronRight size={15} aria-hidden="true" />
    </GalleryLink>
  );
}

const KINDS: [GalleryKind, string, JSX.Element][] = [['syllabus', 'Syllabus', <Page size={15} />], ['slides', 'Slides', <Slide size={16} />]];

interface Ready { files: { placement: GalleryPlacement; file: File }[]; course: string }
/** What stood in the form when the button was pressed. That is what goes up, whatever is changed until it does. */
interface Pressed extends Ready { form: UploadForm }

/** What is ready to be sent of what is on screen, or what is missing in it. */
function readForm({ kind, placement, syllabus, slides }: UploadForm): Ready | { problems: PlacementProblems & { file?: string; titles: (string | undefined)[] } } {
  const place = readDraft(placement, new Date());
  const titles = kind === 'slides' ? slides.map((s) => readTitle(s.title)) : [];
  const chosen = kind === 'slides' ? slides.map((s) => s.file) : syllabus ? [syllabus] : [];
  if ('problems' in place || !chosen.length || titles.some((t) => 'problem' in t)) {
    return {
      problems: {
        ...('problems' in place && place.problems),
        file: chosen.length ? undefined : NO_FILE,
        titles: titles.map((t) => ('problem' in t ? t.problem : undefined)),
      },
    };
  }
  return {
    course: place.course,
    files: chosen.map((file, i) => {
      const title = titles[i];
      return { file, placement: { ...place, kind, title: title && 'title' in title ? title.title : null } };
    }),
  };
}

function Form({ phone, onSent }: { phone: boolean; onSent: () => void }) {
  const { access, expired } = useSession();
  const { queue, form, setForm } = useDesk();
  const { kind, placement } = form;
  const el = useRef<HTMLFormElement>(null);

  /** How often it was pressed with something missing. From then on that is said, until nothing is. */
  const [tries, setTries] = useState(0);
  const read = tries ? readForm(form) : null;
  const problems = read && 'problems' in read ? read.problems : { titles: [] };
  useEffect(() => {
    if (tries) el.current!.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [tries]);

  const [sent, setSent] = useState(0);
  // The focus is not lost with the title it was at.
  useEffect(() => {
    if (sent && document.activeElement === document.body) el.current!.querySelector<HTMLElement>('.gal-form__go')!.focus();
  }, [sent]);
  /** The place for the files begins anew with each of these: nobody has been at it since the press. */
  const [round, setRound] = useState(0);

  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState<Failed | null>(null);
  /** What is ready to go under a course that nobody has had, once they have said that it is right. */
  const [doubt, setDoubt] = useState<Pressed | null>(null);
  /** Those they have said yes to. */
  const [sure, setSure] = useState<string[]>([]);

  // What is sent is taken out of the form as it is by then.
  const now = useRef(form);
  now.current = form;
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);

  async function press(): Promise<void> {
    setFailed(null);
    const ready = readForm(form);
    if ('problems' in ready) return setTries((n) => n + 1);
    if (!access) return expired();
    const pressed = { ...ready, form };
    if (sure.includes(ready.course)) return send(pressed, true);
    setAsking(true);
    const r = await aboutCourse(ready.course);
    if (!here.current) return;
    setAsking(false);
    if (!r.ok) return isShut(r) ? expired() : setFailed(r);
    if (r.body.known) send(pressed, false);
    // Another dialog opened meanwhile, or the quarters, is what they are at now. The next press has its answer at once.
    else if (!document.querySelector('[role="dialog"]')) setDoubt(pressed);
  }

  /** Whatever was filled in since the press stays in the form. */
  function send({ course, files, form: then }: Pressed, newCourse: boolean) {
    const { quarter, instructors } = files[0]!.placement;
    queue.add(files.map((f) => ({ ...f, newCourse })));
    const { placement: is, syllabus, slides, ...rest } = now.current;
    const sameNames = is.typing === then.placement.typing && is.instructors.join() === then.placement.instructors.join();
    setForm({
      ...rest,
      placement: {
        course: normalizeCourse(is.course) === course ? course : is.course,
        quarter: is.quarter,
        ...(sameNames ? { instructors, typing: '' } : { instructors: is.instructors, typing: is.typing }),
      },
      ...(then.kind === 'slides'
        ? { syllabus, slides: slides.filter((s) => !files.some((f) => f.file === s.file)) }
        : { syllabus: syllabus === then.syllabus ? null : syllabus, slides }),
    }, { course, quarter, instructors, typing: '' });
    setTries(0);
    setSent((n) => n + 1);
    if (rest.kind === then.kind && slides === then.slides && syllabus === then.syllabus) setRound((n) => n + 1);
    onSent();
  }

  const n = form.slides.length;
  const other = KINDS[kind === 'syllabus' ? 1 : 0]![0];
  function onTabKey(e: KeyboardEvent<HTMLElement>) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    flushSync(() => setForm({ ...form, kind: other }));
    e.currentTarget.querySelector<HTMLElement>('[aria-selected="true"]')!.focus();
  }

  return (
    <>
      <form
        ref={el}
        className="gal-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!asking) void press();
        }}
      >
        <div className="tabs gal-form__kind" role="tablist" aria-label="What is it?" onKeyDown={onTabKey}>
          {KINDS.map(([value, name, icon]) => (
            <button
              key={value}
              type="button"
              role="tab"
              id={`gal-tab-${value}`}
              aria-selected={value === kind}
              tabIndex={value === kind ? 0 : -1}
              className={`tab${value === kind ? ' tab--active' : ''}`}
              onClick={() => setForm({ ...form, kind: value })}
            >
              {icon} {name}
            </button>
          ))}
        </div>
        <div className="gal-form__fields" role="tabpanel" aria-labelledby={`gal-tab-${kind}`}>
          <PlacementFields draft={placement} problems={problems} now={new Date()} onChange={(d) => setForm({ ...form, placement: d })} />
          <FilesField key={`${kind}${round}`} phone={phone} problem={problems.file} titleProblems={problems.titles} />
          <div className="gal-notes">
            <p className="gal-notes__title">Before you upload</p>
            <ul>
              <li>No exams, quizzes, homework or answers.</li>
              <li>Every file goes to Anthropic, where Claude checks it before anyone sees it. We don't tell them who sent it.</li>
              <li>Names on the pages stay visible. Leave out files with students' grades or ID numbers.</li>
              <li>The gallery never shows who uploaded something.</li>
            </ul>
            <a className="tlink" href="/privacy.html#gallery" target="_blank" rel="noopener noreferrer">How we handle files</a>
          </div>
          {failed && <Message tone="error">{failedText(failed)}</Message>}
          <button
            type="submit"
            className="btn btn--primary gal-form__go"
            aria-busy={asking || undefined}
            onClick={(e) => { if (e.detail > 1) e.preventDefault(); }} // a double click is one press
          >
            {kind === 'syllabus' ? 'Upload the syllabus' : n ? `Upload ${n} ${pluralize(n, 'file')}` : 'Upload slides'}
          </button>
        </div>
      </form>
      {doubt && access && (
        <Dialog
          label={`Is ${doubt.course} right?`}
          title={`Is ${doubt.course} right?`}
          meta="We haven't seen this course before. Files go under exactly this code."
          onClose={() => setDoubt(null)}
        >
          <div className="mappop__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                setSure([...sure, doubt.course]);
                setDoubt(null);
                send(doubt, true);
              }}
            >
              Yes, upload
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                flushSync(() => setDoubt(null)); // it gives the focus back first
                el.current!.querySelector<HTMLElement>('.gal-form__pair input')!.focus();
              }}
            >
              Change it
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
