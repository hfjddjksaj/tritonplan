import { quarterLabel, type GalleryKind } from '@triton/shared';

const IGNORE = "If you didn't ask for this, you can ignore this email.";

export function verifyEmailMail(link: string): { subject: string; text: string } {
  return {
    subject: 'Confirm your TritonPlan email',
    // The confirm page asks for the sign-up password (it proves the mailbox owner also chose it), so say so here.
    text: `Confirm your TritonPlan email: open this link and enter the password you chose when you signed up.\n\n${link}\n\n${IGNORE}\n`,
  };
}

/** Sent when someone submits sign-up for a Google-only account: only the mailbox owner can choose the password. */
export function addPasswordMail(link: string): { subject: string; text: string } {
  return {
    subject: 'Set a password for TritonPlan',
    text: `Your TritonPlan account signs in with Google. To also sign in with a password, choose one here:\n\n${link}\n\n${IGNORE}\n`,
  };
}

/**
 * Sent on repeat sign-up for an unverified address. The link confirms the password submitted with it, so only
 * someone holding both the mailbox and that password can finish: a stranger's sign-up dead-ends with the owner.
 */
export function finishSignupMail(link: string): { subject: string; text: string } {
  return {
    subject: 'Finish signing up for TritonPlan',
    text: `To finish signing up for TritonPlan, open this link and enter the password you just chose:\n\n${link}\n\n${IGNORE}\n`,
  };
}

/** Sent when someone signs up with an address that already signs in with Google; the link confirms the password, as above. */
export function googleSignupMail(link: string): { subject: string; text: string } {
  return {
    subject: 'Confirm your TritonPlan password',
    text:
      'This email already signs in to TritonPlan with Google. ' +
      `To sign in with the password you just chose as well, open this link and enter it:\n\n${link}\n\n${IGNORE}\n`,
  };
}

export function resetPasswordMail(link: string): { subject: string; text: string } {
  return {
    subject: 'Reset your TritonPlan password',
    text: `Use this link to choose a new TritonPlan password:\n\n${link}\n\n${IGNORE}\n`,
  };
}

const REPORT_REASONS = {
  instructor: 'an instructor asks for it to be taken down',
  wrong: 'wrong or out of date',
  exam: 'an exam or answers',
  other: 'something else',
};

/** What a stranger typed, on one line, so that none of it can pass for a line of the mail itself. */
const oneLine = (typed: string) => typed.replace(/[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]+/gu, ' ');

/** To the owner of the gallery, when somebody reports a file. */
export function galleryReportMail(report: {
  course: string;
  quarter: string;
  kind: GalleryKind;
  title: string | null;
  reason: keyof typeof REPORT_REASONS;
  message: string;
  contact: string | null;
  link: string;
}): { subject: string; text: string } {
  const { course, quarter, kind, title, reason, message, contact, link } = report;
  return {
    subject: 'A file in the TritonPlan gallery was reported',
    text:
      `${course}, ${quarterLabel(quarter)}, ${kind}${title === null ? '' : `: ${oneLine(title)}`}\n` +
      `Reason given: ${REPORT_REASONS[reason]}\n\n${link}\n\n` +
      `A visitor typed what follows. Nobody has checked it.\n\nMessage: ${oneLine(message)}\nContact: ${contact === null ? 'none' : oneLine(contact)}\n`,
  };
}

/** To the owner of the gallery, once a day while files wait for their decision. */
export function galleryDigestMail(held: number, reports: number, link: string): { subject: string; text: string } {
  return {
    subject: 'Files in the TritonPlan gallery wait for you',
    text: `Files held for your decision: ${held}\nOpen reports: ${reports}\n\n${link}\n`,
  };
}
