import { describe, expect, it } from 'vitest';
import type { FileState } from './file';
import { asksFirst, buttonsFor, stillElsewhere, whatHappened, whyHeld, type Did, type HeldFile, type OwnerAction } from './owner';

const of = (state: FileState | undefined, reason: string | null = null) => ({ state, reason });

describe('what can be done with a file', () => {
  it.each<[string, ReturnType<typeof of>, string, string, string?, string?]>([
    ['a held one', of('held', 'exam'), 'approve refuse', 'move hide refuse_ban block', 'approve refuse hide', 'move refuse_ban block'],
    ['one that may be explicit', of('held', 'explicit'), 'approve refuse hide', 'move refuse_ban block'],
    ['one in the gallery', of('shown'), 'block hide', 'move remove'],
    ['a hidden one', of('hidden'), 'restore block', 'move remove'],
    ['a hidden one that may be explicit', of('hidden', 'explicit'), 'restore block', 'move remove'],
    ['one that was taken down', of('blocked'), 'remove', ''],
    ['a refused one', of('refused', 'exam'), '', ''],
    ['one that is being looked at', of('checking'), '', ''],
    ['one whose uploader is asked', of('asking'), '', ''],
    ['one that failed', of('failed'), '', ''],
    ["one whose state one isn't told", of(undefined), '', ''],
  ])('%s', (_, file, main, more, phoneMain = main, phoneMore = more) => {
    const read = (phone: boolean) => {
      const b = buttonsFor(file, phone);
      return [b.main.join(' '), b.more.join(' ')];
    };
    expect(read(false)).toEqual([main, more]);
    expect(read(true)).toEqual([phoneMain, phoneMore]);
  });

  it('asks before what cannot be taken back', () => {
    const all: OwnerAction[] = ['approve', 'restore', 'refuse', 'refuse_ban', 'hide', 'block', 'remove', 'move'];
    const asked = (file: ReturnType<typeof of>) => all.filter((action) => asksFirst(action, file)).join(' ');
    expect(asked(of('held', 'exam'))).toBe('refuse_ban block remove');
    expect(asked(of('held', 'explicit'))).toBe('refuse refuse_ban block remove');
    expect(asked(of('shown'))).toBe('refuse_ban block remove');
    expect(asked(of('blocked'))).toBe('refuse_ban block');
  });
});

describe('why a file was held', () => {
  const held = (reason: string | null, more: Partial<HeldFile> = {}): HeldFile => ({
    id: 'a', course: 'CSE 12', quarter: 'FA26', kind: 'slides', title: 'Lecture 9: Hash tables', instructors: ['Theo Lindqvist'],
    pages: 8, reason, addedOn: '2027-01-10', fromSame: 0, like: null, ...more,
  });
  const like = (state: 'hidden' | 'blocked' | 'refused'): Pick<HeldFile, 'like'> => ({
    like: { state, course: 'MATH 20D', quarter: 'FA26', kind: 'slides', title: 'Lecture 2: Direction fields' },
  });
  const USUAL = "Nobody else can see it until you approve it. If you do nothing, it's deleted 30 days after it came in.";
  const WHICH = 'MATH 20D, Fall 2026, Lecture 2: Direction fields.';
  const BLURRED = 'The pages stay blurred until you choose to see them.';

  it.each<[string, HeldFile, string, string, string]>([
    ['exam', held('exam'), 'Looks like an exam or homework', 'Held: looks like an exam or homework.', USUAL],
    ['unrelated', held('unrelated'), "Doesn't look like a syllabus or slides", "Held: doesn't look like a syllabus or slides.", `Or something is wrong with the title or an instructor's name. ${USUAL}`],
    ['personal', held('personal'), "May show students' personal information", "Held: may show students' personal information.", USUAL],
    ['unsure', held('unsure'), "Claude wasn't sure", "Held: Claude wasn't sure.", USUAL],
    ['unavailable', held('unavailable'), "Claude couldn't check it", "Held: Claude couldn't check it.", USUAL],
    ['like_blocked', held('like_blocked', like('blocked')), 'Like a file you took down', 'Held: like a file you took down.', `${WHICH} ${USUAL}`],
    ['like_hidden', held('like_hidden', like('hidden')), 'Like a file you hid', 'Held: like a file you hid.', `${WHICH} ${USUAL}`],
    ['like_refused', held('like_refused', like('refused')), 'Like a file you refused', 'Held: like a file you refused.', `${WHICH} ${USUAL}`],
    ['explicit', held('explicit'), 'May have explicit images', 'Held: may have explicit images.', BLURRED],
    ['the one it was like is gone', held('like_hidden'), 'Like a file you hid', 'Held: like a file you hid.', USUAL],
    ['the one it was like was hidden then and is taken down now', held('like_hidden', like('blocked')), 'Like a file you took down', 'Held: like a file you took down.', `${WHICH} ${USUAL}`],
    ['another reason, and like one', held('exam', like('blocked')), 'Looks like an exam or homework', 'Held: looks like an exam or homework.', `Like a file you took down: ${WHICH} ${USUAL}`],
    ['explicit, and like one', held('explicit', like('refused')), 'May have explicit images', 'Held: may have explicit images.', `Like a file you refused: ${WHICH} ${BLURRED}`],
    ["a reason this page doesn't know", held('news'), 'Waiting for your decision', 'Held: waiting for your decision.', USUAL],
    ['none at all', held(null), 'Waiting for your decision', 'Held: waiting for your decision.', USUAL],
  ])('%s', (_, file, short, lead, long) => {
    expect(whyHeld(file)).toEqual({ short, lead, long });
  });

  it('says that a syllabus is like another by its kind, as it has no title', () => {
    const file = held('like_blocked', { like: { ...like('blocked').like!, kind: 'syllabus', title: null } });
    expect(whyHeld(file).long).toBe(`MATH 20D, Fall 2026, Syllabus. ${USUAL}`);
  });

  it.each<[string, HeldFile['question'], string]>([
    ['the quarter', { quarter: { said: 'FA26' } }, 'the document says Fall 2026'],
    ['the course', { course: { said: 'CSE 15L' } }, 'the document says CSE 15L'],
    ['both', { quarter: { said: 'S126' }, course: { said: 'CSE 15L' } }, 'the document says CSE 15L and Summer I 2026'],
    ['the instructor', { instructor: { missing: 'Theo Lindqvist' } }, "the document doesn't name Theo Lindqvist"],
    ['all', { quarter: { said: 'FA26' }, course: { said: 'CSE 15L' }, instructor: { missing: 'Theo Lindqvist' } }, "the document says CSE 15L and Fall 2026 and doesn't name Theo Lindqvist"],
  ])('nobody can be asked about %s', (_, question, says) => {
    expect(whyHeld(held('unsure', { question }))).toEqual({
      short: "Doesn't match what was entered",
      lead: `Held: ${says}, and whoever sent it can't be asked any more.`,
      long: 'Change it, or approve it as it is.',
    });
    // Any other reason is news of its own.
    expect(whyHeld(held('exam', { question }))).toEqual({
      short: 'Looks like an exam or homework',
      lead: 'Held: looks like an exam or homework.',
      long: `${says[0]!.toUpperCase()}${says.slice(1)}, and whoever sent it can't be asked any more. Change it, or approve it as it is.`,
    });
  });

  it('never leaves out that it may be explicit, nor what it is like', () => {
    const { short, long } = whyHeld(held('explicit', { question: { course: { said: 'CSE 15L' } }, ...like('blocked') }));
    expect(short).toBe('May have explicit images');
    expect(long).toBe(`The document says CSE 15L, and whoever sent it can't be asked any more. Change it, or approve it as it is. Like a file you took down: ${WHICH} ${BLURRED}`);
  });

  it('counts what else waits from the same person, and says no more of them', () => {
    expect(whyHeld(held('exam', { fromSame: 3 })).long).toBe(`${USUAL} 3 more waiting files came from the same person.`);
    expect(whyHeld(held('exam', { fromSame: 1 })).long).toBe(`${USUAL} 1 more waiting file came from the same person.`);
  });
});

describe('what has become of it', () => {
  it.each<[OwnerAction, Did, string]>([
    ['approve', { state: 'shown' }, 'In the gallery.'],
    ['approve', { state: 'asking' }, 'Approved. It shows once its uploader has answered a question about it.'],
    ['approve', { state: 'merged' }, "Approved. The gallery already had this document, so there's still one."],
    ['approve', { state: 'refused' }, "Not shown: it's a copy of something you took down."],
    ['approve', { state: 'failed' }, 'Not shown: its pages are lost.'],
    ['restore', { state: 'held' }, 'Back among the held files.'],
    ['restore', { state: 'shown' }, 'In the gallery.'],
    ['restore', { state: 'merged' }, "The gallery already had this document, so there's still one."],
    ['restore', { state: 'failed' }, 'Not shown: its pages are lost.'],
    ['refuse', { state: 'refused' }, 'Refused.'],
    ['refuse_ban', { state: 'refused', banned: true }, "Refused, and that person's uploads are off."],
    ['refuse_ban', { state: 'refused', banned: false }, "Refused. Uploads weren't turned off: that account is gone, or it's yours."],
    ['hide', { state: 'hidden', alsoShown: [] }, 'Hidden.'],
    ['block', { state: 'blocked', alsoShown: [] }, 'Taken down.'],
    ['remove', { state: null }, 'Removed.'],
    ['remove', { state: null, alsoBlocked: [] }, 'It may be uploaded again.'],
    ['move', { state: 'held' }, 'Changed.'],
    ['move', { state: 'shown' }, 'Changed.'],
    ['move', { state: 'merged' }, "Changed. The gallery already had this document, so there's still one."],
    ['move', { state: 'failed' }, 'Not shown: its pages are lost.'],
  ])('%s: %o', (action, did, text) => {
    expect(whatHappened(action, did)).toBe(text);
  });

  it('does not promise that it may come back while a copy of it keeps it out', () => {
    const copy = { id: 'b', course: 'MATH 20D', quarter: 'FA26', kind: 'slides' as const, title: 'Lecture 2', instructors: [] };
    expect(whatHappened('remove', { state: null, alsoBlocked: [copy] })).toBe('Allowed here. The same document is still taken down elsewhere.');
  });
});

it.each<[OwnerAction, 'slides' | 'syllabus', number, string]>([
  ['block', 'slides', 2, 'The same slides are still in the gallery in two other places. Take those down too?'],
  ['block', 'syllabus', 1, 'The same syllabus is still in the gallery in one other place. Take that one down too?'],
  ['hide', 'slides', 11, 'The same slides are still in the gallery in 11 other places. Hide those too?'],
  ['remove', 'slides', 2, "The same document is still taken down in two other places, so it can't come back yet. Allow those too?"],
  ['remove', 'slides', 1, "The same document is still taken down in one other place, so it can't come back yet. Allow that one too?"],
])('the same document elsewhere, after %s of %s: %i', (action, kind, n, text) => {
  const { fact, question } = stillElsewhere(action, kind, n);
  expect(`${fact} ${question}`).toBe(text);
});
