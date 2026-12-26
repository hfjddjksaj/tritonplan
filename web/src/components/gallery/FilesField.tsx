/** The files of the upload form: choosing or dropping them, and for slides the title each will have. */
import { useId, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { useFocusNext } from '../../hooks/useFocusNext';
import { fileSize } from '../../lib/gallery/copy';
import { ACCEPT, checkFile, titleFromName } from '../../lib/gallery/file-check';
import { X } from '../icons';
import { Upload } from './icons';
import { useDesk } from './session';

/** So many of the files that were not taken are named. */
const NAMED = 3;

const isSame = (a: File, b: File) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

/** `problem`: what is wrong with there being none. `titleProblems`: with the title of each of the slides. */
export function FilesField({ phone, problem, titleProblems }: {
  phone: boolean;
  problem?: string;
  titleProblems: (string | undefined)[];
}): JSX.Element {
  const { form, setForm } = useDesk();
  const { kind, syllabus, slides } = form;
  const many = kind === 'slides';
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  /** Why some of the last ones were not taken. */
  const [refused, setRefused] = useState<string[]>([]);
  const [over, setOver] = useState(false);

  function take(files: File[]) {
    if (!files.length) return;
    if (!many && files.length > 1) return setRefused(['A syllabus is one file. Slides go under Slides, above.']);
    const good = files.filter((f) => checkFile(f) === null);
    const bad = files.flatMap((f) => { const why = checkFile(f); return why === null ? [] : [`${f.name}: ${why}`]; });
    setRefused(bad.length > NAMED + 1 ? [...bad.slice(0, NAMED), `And ${bad.length - NAMED} more files.`] : bad);
    if (!good.length) return;
    if (!many) return setForm({ ...form, syllabus: good[0]! });
    const more = good.filter((f, i) => ![...slides.map((s) => s.file), ...good.slice(0, i)].some((other) => isSame(f, other)));
    setForm({ ...form, slides: [...slides, ...more.map((file) => ({ file, title: titleFromName(file.name) }))] });
  }

  const focusNext = useFocusNext(box, '.gal-x', () => box.current!.querySelector<HTMLElement>('.gal-choose')!);

  const none = many ? !slides.length : !syllabus;
  const choose = many ? (phone && !none ? 'Choose more files' : 'Choose files') : none ? 'Choose a file' : 'Choose another file';
  const button = {
    type: 'button',
    'aria-invalid': problem ? true : undefined,
    'aria-describedby': problem ? `${id}h ${id}p` : `${id}h`,
    onClick: () => input.current!.click(),
  } as const;
  const drop = {
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes('Files')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes('Files')) return;
      e.preventDefault();
      setOver(false);
      take([...e.dataTransfer.files]);
    },
  };

  return (
    <div ref={box} className="gal-files">
      <div className="field" role="group" aria-labelledby={`${id}l`}>
        <span id={`${id}l`} className="field__label">{many ? 'Files' : 'File'}</span>
        <input
          ref={input}
          type="file"
          hidden
          accept={ACCEPT}
          multiple={many}
          onChange={(e) => {
            take([...e.target.files!]);
            e.target.value = ''; // so that the same one can be chosen again
          }}
        />
        {phone ? (
          <button {...button} className="btn gal-choose"><Upload size={16} /> {choose}</button>
        ) : (
          <div className="gal-drop" data-over={over || undefined} {...drop}>
            <Upload size={18} />
            <span>
              {many ? 'Drop slides here' : none ? 'Drop the syllabus here' : 'Drop another one here'}, or{' '}
              <button {...button} className="tlink gal-choose">{choose.toLowerCase()}</button>
            </span>
          </div>
        )}
        <span id={`${id}h`} className="gal-drop__hint">PDF, PowerPoint or Word, up to 500 MB and 400 pages{many ? ' each' : ''}.</span>
        {problem && <span id={`${id}p`} className="field__note field__error">{problem}</span>}
        {refused.length > 0 && (
          <div className="msg msg--error" role="alert">{refused.map((line) => <p key={line}>{line}</p>)}</div>
        )}
      </div>
      {!many && syllabus && (
        <ul className="gal-list gal-picked">
          <Picked file={syllabus} onRemove={() => { setForm({ ...form, syllabus: null }); focusNext(0); }} />
        </ul>
      )}
      {many && slides.length > 0 && (
        <div className="field">
          <span className="field__label">Titles people will see</span>
          <ul className="gal-list gal-picked">
            {slides.map(({ file, title }, i) => (
              <Picked
                key={`${file.name} ${file.size} ${file.lastModified}`}
                file={file}
                onRemove={() => { setForm({ ...form, slides: slides.filter((s) => s.file !== file) }); focusNext(i); }}
              >
                <input
                  className="field__input"
                  aria-label={`Title of file ${i + 1}`}
                  aria-invalid={titleProblems[i] ? true : undefined}
                  aria-describedby={titleProblems[i] && `${id}t${i}`}
                  autoComplete="off"
                  value={title}
                  onChange={(e) => setForm({ ...form, slides: slides.map((s) => (s.file === file ? { file, title: e.target.value } : s)) })}
                  // Done with this title is not done with them all.
                  onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
                />
                {titleProblems[i] && <span id={`${id}t${i}`} className="field__note field__error">{titleProblems[i]}</span>}
              </Picked>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Picked({ file, onRemove, children }: { file: File; onRemove: () => void; children?: ReactNode }) {
  return (
    <li className="gal-picked__row">
      <div className="gal-picked__main">
        {children}
        <span className="gal-picked__file">{file.name}, {fileSize(file.size)}</span>
      </div>
      <button type="button" className="gal-x" aria-label={`Remove ${file.name}`} onClick={onRemove}><X size={14} aria-hidden="true" /></button>
    </li>
  );
}
