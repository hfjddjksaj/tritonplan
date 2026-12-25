import { expect, test } from 'vitest';
import {
  addPasswordMail, finishSignupMail, galleryDigestMail, galleryReportMail, googleSignupMail, resetPasswordMail, verifyEmailMail,
} from './templates';

test('mail templates carry subject, link and the ignore line', () => {
  const v = verifyEmailMail('https://tritonplan.cn/#/verify?token=abc');
  expect(v.subject).toBe('Confirm your TritonPlan email');
  // The confirm page asks for the sign-up password (R18), so the mail says so up front.
  expect(v.text).toBe(
    'Confirm your TritonPlan email: open this link and enter the password you chose when you signed up.\n\n' +
      "https://tritonplan.cn/#/verify?token=abc\n\nIf you didn't ask for this, you can ignore this email.\n",
  );
  expect(v.text).toContain("If you didn't ask for this, you can ignore this email.");
  const r = resetPasswordMail('https://x/y');
  expect(r.subject).toBe('Reset your TritonPlan password');
  expect(r.text).toContain('https://x/y');
  expect(r.text).toContain("If you didn't ask for this, you can ignore this email.");
});

test("addPasswordMail carries subject, link and the ignore line", () => {
  const m = addPasswordMail("https://x/reset#token=t");
  expect(m.subject).toBe("Set a password for TritonPlan");
  expect(m.text).toContain("Your TritonPlan account signs in with Google. To also sign in with a password, choose one here:");
  expect(m.text).toContain("https://x/reset#token=t");
  expect(m.text).toContain("If you didn't ask for this, you can ignore this email.");
});

test("finishSignupMail asks for the password just chosen", () => {
  const m = finishSignupMail("https://x/verify#token=t");
  expect(m.subject).toBe("Finish signing up for TritonPlan");
  expect(m.text).toContain("To finish signing up for TritonPlan, open this link and enter the password you just chose:");
  expect(m.text).toContain("https://x/verify#token=t");
  expect(m.text).toContain("If you didn't ask for this, you can ignore this email.");
});

test("googleSignupMail says the address already signs in with Google", () => {
  const m = googleSignupMail("https://x/verify#token=t");
  expect(m.subject).toBe("Confirm your TritonPlan password");
  expect(m.text).toContain(
    "This email already signs in to TritonPlan with Google. To sign in with the password you just chose as well, open this link and enter it:",
  );
  expect(m.text).toContain("https://x/verify#token=t");
  expect(m.text).toContain("If you didn't ask for this, you can ignore this email.");
});

const reported = {
  course: 'MATH 20D', quarter: 'WI26', kind: 'syllabus' as const, title: null, reason: 'instructor' as const,
  message: 'These are mine.', contact: null, link: 'https://x/gallery/f/1',
};

test('galleryReportMail says what was reported and which part of it a visitor typed', () => {
  expect(galleryReportMail(reported)).toEqual({
    subject: 'A file in the TritonPlan gallery was reported',
    text:
      'MATH 20D, Winter 2026, syllabus\nReason given: an instructor asks for it to be taken down\n\nhttps://x/gallery/f/1\n\n' +
      'A visitor typed what follows. Nobody has checked it.\n\nMessage: These are mine.\nContact: none\n',
  });
});

test('nothing typed can begin a line of its own in galleryReportMail or turn its direction', () => {
  const typed = 'a\r\nb\u0000c\u0085d\u2028e\u2029f\u202eg\u2066h\u001b[1mi';
  const { subject, text } = galleryReportMail({ ...reported, kind: 'slides', title: typed, message: typed, contact: typed });
  const plain = 'a b c d e f g h [1mi';
  expect(subject).toBe('A file in the TritonPlan gallery was reported');
  expect(text).toContain(`slides: ${plain}\n`);
  expect(text).toContain(`\nMessage: ${plain}\nContact: ${plain}\n`);
});

test('galleryDigestMail gives the counts and the link, and a line each for what stands still', () => {
  const link = 'https://x/gallery/review';
  expect(galleryDigestMail({ held: 3, reports: 1, unconverted: 0, diskFull: false }, link)).toEqual({
    subject: 'The TritonPlan gallery is waiting for you',
    text: 'Files held for your decision: 3\nOpen reports: 1\n\nhttps://x/gallery/review\n',
  });
  expect(galleryDigestMail({ held: 0, reports: 0, unconverted: 2, diskFull: true }, link).text).toBe(
    'Files held for your decision: 0\nOpen reports: 0\n' +
      'Files waiting more than an hour for the converter: 2\nUploads are off: the disk is nearly full.\n\nhttps://x/gallery/review\n',
  );
});
