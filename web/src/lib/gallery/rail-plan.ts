/**
 * What of a course is open beside a file. All of it, if it fits; only when it does not is something folded up, so that more
 * can be seen at once. What each part takes is reckoned from gallery.css ("the course beside it"), not measured: a row too
 * many or too few does no harm, and everything has its place before it is first drawn.
 */
import { fileName } from './copy';
import type { CourseListing, InstructorFiles, ListedFile } from './listing';

/** So many slide decks of one instructor are listed where not all fit. */
export const DECKS = 5;

const HEAD = 34;
/** Under what a quarter has. */
const UNDER = 8;
const NAME = 27;
const BETWEEN = 8;
const ROW = 34;
/** Another line of a title that is too long for one. */
const LINE = 19;
const LETTERS = 30;
const MORE = 24;

type Quarter = CourseListing['quarters'][number];

export const instructorKey = (quarter: string, { name }: InstructorFiles): string => `${quarter} ${name}`;

const rows = (kind: 'syllabus' | 'slides', files: ListedFile[]) =>
  files.reduce((sum, file) => sum + ROW + LINE * (Math.ceil(fileName({ kind, ...file }).length / LETTERS) - 1), 0);
const decks = ({ slides }: InstructorFiles, whole: boolean) =>
  whole || slides.length <= DECKS ? rows('slides', slides) : rows('slides', slides.slice(0, DECKS)) + MORE;
/** What a quarter takes when it is opened, without its name, which is there anyway. */
const opened = ({ quarter, instructors }: Quarter, whole: ReadonlySet<string>) =>
  instructors.reduce((sum, p) => sum + NAME + BETWEEN + rows('syllabus', p.syllabi) + decks(p, whole.has(instructorKey(quarter, p))), UNDER - BETWEEN);

/**
 * `open`: quarters. `whole`: instructors all of whose decks are listed. In little room the quarter of the open file comes
 * first, then as many of the others as fit, from the newest on, and with what is left the decks after the fifth.
 */
export function railPlan(quarters: Quarter[], at: { id: string; quarter: string | null }, room: number): { open: string[]; whole: string[] } {
  const theirs = (p: InstructorFiles) => [...p.syllabi, ...p.slides].some((f) => f.id === at.id);
  const here = quarters.find((q) => q.quarter === at.quarter);
  const open: Quarter[] = [];
  const whole = new Set<string>();
  let left = room - quarters.length * HEAD;

  const longLists = (q: Quarter) => q.instructors.filter((p) => p.slides.length > DECKS && !whole.has(instructorKey(q.quarter, p)));
  /** Lists all decks of whom there is room for. */
  const lengthen = (q: Quarter, people: InstructorFiles[]) => {
    for (const p of people) {
      const more = decks(p, true) - decks(p, false);
      if (more > left) continue;
      left -= more;
      whole.add(instructorKey(q.quarter, p));
    }
  };

  if (here) {
    // The open file is in sight, whatever room that takes.
    for (const p of here.instructors) if (p.slides.findIndex((f) => f.id === at.id) >= DECKS) whole.add(instructorKey(here.quarter, p));
    open.push(here);
    left -= opened(here, whole);
    const long = longLists(here);
    lengthen(here, [...long.filter(theirs), ...long.filter((p) => !theirs(p))]);
  }
  for (const q of quarters) {
    if (q === here) continue;
    const takes = opened(q, whole);
    if (takes > left) break;
    left -= takes;
    open.push(q);
  }
  for (const q of open) lengthen(q, longLists(q));
  return { open: open.map((q) => q.quarter), whole: [...whole] };
}
