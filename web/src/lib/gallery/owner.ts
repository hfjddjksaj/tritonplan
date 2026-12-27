/** What the gallery's owner decides about a file: which files wait and why, what can be done with one, and what is said of it. */
import type { MouseEvent } from 'react';
import { quarterLabel, type GalleryKind } from '@triton/shared';
import { apiPost, NO_ANSWER, type ApiResult } from '../cloud/api';
import { pluralize } from '../format';
import { fileName } from './copy';
import type { FileState, FileView } from './file';
import type { Question } from './own-uploads';

/** A file as the owner is told of it elsewhere. Who sent it is in none of these. */
export interface Elsewhere { id: string; course: string; quarter: string; kind: GalleryKind; title: string | null; instructors: string[] }

export interface HeldFile extends Elsewhere {
  pages: number | null;
  reason: string | null;
  addedOn: string;
  /** How many others wait from the same account. */
  fromSame: number;
  /** What the document contradicts, where nobody is left to be asked about it. */
  question?: Question;
  /** One that was decided about, and that this one is much like. */
  like: { state: 'hidden' | 'blocked' | 'refused'; course: string; quarter: string; kind: GalleryKind; title: string | null } | null;
}

export interface OpenReport {
  id: string;
  fileId: string;
  reason: 'instructor' | 'wrong' | 'exam' | 'other';
  message: string;
  contact: string | null;
  sentOn: string;
  file: { course: string; quarter: string; kind: GalleryKind; title: string | null; state: FileState };
}

/**
 * A button that is not to be pressed yet. Not by `disabled`, which would take the focus from the one that has just been
 * pressed. Every button of the owner's that waits for something is one of these.
 */
export const pressable = (off: boolean, press: () => void) => ({
  'aria-disabled': off || undefined,
  onClick: (e: MouseEvent<HTMLButtonElement>) => {
    if (off) return;
    e.currentTarget.focus(); // a click does not give it everywhere
    press();
  },
});

/** Where the answer below is. */
export const QUEUE = '/owner/queue';
/** The 200 that have waited longest, the 200 newest reports, and how many there are of both. */
export interface OwnerQueue { held: HeldFile[]; heldTotal: number; reports: OpenReport[]; reportsTotal: number }

export type ListedState = 'shown' | 'hidden' | 'blocked' | 'refused';
/** A file in the list of a state. */
export type StateFile = Omit<HeldFile, 'like' | 'fromSame' | 'question'> & { changedOn: string };
/** The 200 that have come to be so last, and how many there are of every state. */
export interface FilesByState { files: StateFile[]; totals: Record<ListedState, number> }
/** Where that is. */
export const filesIn = (state: ListedState) => `/owner/files?state=${state}`;

/** The reports file by file, the file reported last on top, and of each the newest first. */
export function reportsByFile(reports: readonly OpenReport[]): { fileId: string; file: OpenReport['file']; reports: OpenReport[] }[] {
  const by = new Map<string, OpenReport[]>();
  // By the day alone, so that those of one day stay as the server has them: newest first.
  for (const report of [...reports].sort((a, b) => b.sentOn.localeCompare(a.sentOn))) {
    const of = by.get(report.fileId);
    if (of) of.push(report);
    else by.set(report.fileId, [report]);
  }
  return [...by].map(([fileId, of]) => ({ fileId, file: of[0]!.file, reports: of }));
}

export type OwnerAction = 'approve' | 'restore' | 'refuse' | 'refuse_ban' | 'hide' | 'block' | 'remove' | 'move';

/** `state`: null once the file is removed. The lists: the same document elsewhere, still in the gallery or still taken down. */
export interface Did { state: FileState | 'merged' | null; banned?: boolean; alsoShown?: Elsewhere[]; alsoBlocked?: Elsewhere[] }

/** POST /api/gallery/owner + `path`. It is always answered with what has become of it, so a 200 without that broke off on the way. */
export async function ownerPost(path: string, body: unknown): Promise<ApiResult> {
  const r = await apiPost(`/api/gallery/owner${path}`, body);
  return r.ok && r.body === null ? NO_ANSWER : r;
}

type Decidable = Pick<FileView, 'state' | 'reason'>;

/** `more`: under "⋯". On a phone the buttons are at the foot of the page, where there is room for a third. */
export function buttonsFor({ state, reason }: Decidable, phone: boolean): { main: OwnerAction[]; more: OwnerAction[] } {
  switch (state) {
    case 'held':
      return reason === 'explicit' || phone
        ? { main: ['approve', 'refuse', 'hide'], more: ['move', 'refuse_ban', 'block'] }
        : { main: ['approve', 'refuse'], more: ['move', 'hide', 'refuse_ban', 'block'] };
    case 'shown':
      return { main: ['block', 'hide'], more: ['move', 'remove'] };
    case 'hidden':
      return { main: ['restore', 'block'], more: ['move', 'remove'] };
    case 'blocked':
      return { main: ['remove'], more: [] };
    default:
      return { main: [], more: [] };
  }
}

/** Refusing is what the page is for, and deletes the file all the same: not in passing one that may show somebody under 18. */
export function asksFirst(action: OwnerAction, { state, reason }: Decidable): boolean {
  switch (action) {
    case 'block':
    case 'refuse_ban':
      return true;
    case 'remove':
      return state !== 'blocked';
    case 'refuse':
      return reason === 'explicit';
    default:
      return false;
  }
}

const REASONS = new Map([
  ['exam', 'Looks like an exam or homework'],
  ['unrelated', "Doesn't look like a syllabus or slides"],
  ['personal', "May show students' personal information"],
  ['unsure', "Claude wasn't sure"],
  ['unavailable', "Claude couldn't check it"],
  ['explicit', 'May have explicit images'],
]);
const LIKE = { blocked: 'Like a file you took down', hidden: 'Like a file you hid', refused: 'Like a file you refused' };

const upper = (text: string) => text[0]!.toUpperCase() + text.slice(1);
/** After "Held: ". */
const lower = (text: string) => (text.startsWith('Claude') ? text : text[0]!.toLowerCase() + text.slice(1));

/** "the document says CSE 12 and 2026 Fall and doesn't name Dana Whitfield, and whoever …" */
function contradiction({ course, quarter, instructor }: Question): string {
  const said = [course?.said, quarter && quarterLabel(quarter.said)].filter(Boolean).join(' and ');
  const parts = [said && `says ${said}`, instructor && `doesn't name ${instructor.missing}`].filter(Boolean);
  return `the document ${parts.join(' and ')}, and whoever sent it can't be asked any more.`;
}

/** `short`: in the list. `lead` and `long`: over its pages, the one in bold. `seen`: the pages are on screen. */
export function whyHeld(file: Pick<HeldFile, 'reason' | 'question' | 'like' | 'fromSame'>, seen = false): { short: string; lead: string; long: string } {
  const { reason, question, like, fromSame } = file;
  const alike = reason?.startsWith('like_') ? reason.slice(5) : null;
  // What was hidden then may be taken down by now.
  const likeWhat = LIKE[(like?.state ?? alike) as keyof typeof LIKE];
  const which = like && `${like.course}, ${quarterLabel(like.quarter)}, ${fileName(like)}.`;
  // The review found nothing: it waits because nobody can answer.
  const only = question && (reason === 'unsure' || reason === null);
  const short = only ? "Doesn't match what was entered" : (alike && likeWhat) || REASONS.get(reason ?? '') || 'Waiting for your decision';

  const long = [
    question && `${only ? '' : `${upper(contradiction(question))} `}Change it, or approve it as it is.`,
    // Claude answers the same for an insult in place of a title, and the pages look all right then.
    reason === 'unrelated' && "Or something is wrong with the title or an instructor's name.",
    which && (alike ? which : `${likeWhat}: ${which}`),
    reason === 'explicit'
      ? !seen && 'The pages stay blurred until you choose to see them.'
      : !question && "Nobody else can see it until you approve it. If you do nothing, it's deleted 30 days after it came in.",
    // A number and nothing more, as nobody learns whose they are.
    fromSame > 0 && `${fromSame} more waiting ${pluralize(fromSame, 'file')} came from the same person.`,
  ];
  return {
    short,
    lead: `Held: ${only ? contradiction(question) : `${lower(short)}.`}`,
    long: long.filter(Boolean).join(' '),
  };
}

/** All that an approval goes by, as one text: where it differs from what was on screen, there is news. */
export function gist(file: Elsewhere & Partial<HeldFile>, { reason, like, question }: Partial<HeldFile> = file): string {
  const { course, quarter, kind, title, instructors } = file;
  return JSON.stringify([course, quarter, kind, title, instructors, reason ?? null, like ?? null, question ?? null]);
}

/** Of a held file that the list has no room for. Only there it says what the file is like. */
export const UNLISTED = 'Decide about some of the listed files first: this one can be approved once it comes up among them.';

/** Another tab, or the owner on another device, was quicker; or it has come to be like another file. */
export const CHANGED = 'This file has changed since you opened it.';

const STILL_ONE = "The gallery already had this document, so there's still one.";
const LOST = 'Not shown: its pages are lost.';

/** Not always what was pressed. */
export function whatHappened(action: OwnerAction, { state, banned, alsoBlocked }: Did): string {
  if (state === 'failed') return LOST;
  switch (action) {
    case 'approve':
      if (state === 'asking') return 'Approved. It shows once its uploader has answered a question about it.';
      if (state === 'merged') return `Approved. ${STILL_ONE}`;
      return state === 'refused' ? "Not shown: it's a copy of something you took down." : 'In the gallery.';
    case 'restore':
      if (state === 'merged') return STILL_ONE;
      return state === 'held' ? 'Back among the held files.' : 'In the gallery.';
    case 'refuse':
      return 'Refused.';
    case 'refuse_ban':
      return banned
        ? "Refused, and that person's uploads are off."
        : "Refused. Uploads weren't turned off: that account is gone, or it's yours.";
    case 'hide':
      return 'Hidden.';
    case 'block':
      return 'Taken down.';
    case 'remove':
      // Only one that was taken down is answered with its copies, and while one still is, the document is turned away.
      if (!alsoBlocked) return 'Removed.';
      return alsoBlocked.length ? 'Allowed here. The same document is still taken down elsewhere.' : 'It may be uploaded again.';
    case 'move':
      return state === 'merged' ? `Changed. ${STILL_ONE}` : 'Changed.';
  }
}

const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** Of the same document elsewhere: that it is still there, and whether the same is to be done with it. */
export function stillElsewhere(action: OwnerAction, kind: GalleryKind, n: number): { fact: string; question: string } {
  const where = `in ${COUNT[n] ?? n} other ${pluralize(n, 'place')}`;
  const those = n === 1 ? 'that one' : 'those';
  if (action === 'remove') {
    return { fact: `The same document is still taken down ${where}, so it can't come back yet.`, question: `Allow ${those} too?` };
  }
  return {
    fact: `The same ${kind === 'slides' ? 'slides are' : 'syllabus is'} still in the gallery ${where}.`,
    question: action === 'hide' ? `Hide ${those} too?` : `Take ${those} down too?`,
  };
}

/** Whether it did what it says on the button. */
export const wentAsAsked = (action: OwnerAction, { state, banned }: Did): boolean =>
  state !== 'failed' && banned !== false && !(action === 'approve' && state === 'refused');
