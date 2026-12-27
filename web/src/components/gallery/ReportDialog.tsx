/** Tells the gallery's owner that something is wrong with a file. For everybody, without an account; the file stays as it is. */
import { useState, type FormEvent } from 'react';
import { quarterLabel } from '@triton/shared';
import { apiPost } from '../../lib/cloud/api';
import { failedText, FILE_GONE, fileName } from '../../lib/gallery/copy';
import type { Place } from '../../lib/gallery/listing';
import { Dialog } from '../Dialog';
import { Field, Message } from '../Field';
import { Choices } from './Choices';

/** All but the id is unknown behind a link one cannot open. */
export interface Reported extends Partial<Place> { id: string }

const REASONS = [
  ['instructor', 'I teach this course and want it taken down'],
  ['wrong', "It's wrong or out of date"],
  ['exam', "It's an exam, homework or answers"],
  ['other', 'Something else'],
] as const;
const TOO_MANY = "That's all the reports we can take from here for now. Try again in an hour.";

/** 'MATH 20D slides, 2027 Winter, Dana Whitfield, Lecture 1', or as much of it as is known. */
const about = ({ course, quarter, kind, title = null, number, instructors = [] }: Reported): string =>
  [
    [course, kind].filter(Boolean).join(' '), quarter && quarterLabel(quarter), ...instructors,
    kind && (title || number) && fileName({ kind, title, number }),
  ].filter(Boolean).join(', ');

export function ReportDialog({ file, onClose }: { file: Reported; onClose: () => void }): JSX.Element {
  const [reason, setReason] = useState<(typeof REASONS)[number][0] | null>(null);
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const ready = reason !== null && message.trim() !== '';

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    const r = await apiPost(`/api/gallery/files/${file.id}/report`, {
      reason, message: message.trim(), contact: contact.trim() || undefined,
    });
    setBusy(false);
    if (r.ok) setSent(true);
    else setError(r.status === 429 ? TOO_MANY : r.status === 404 ? FILE_GONE : failedText(r));
  }

  if (sent) {
    return (
      // Another dialog, so that the focus goes to it and it is read out.
      <Dialog
        key="sent"
        label="Report sent"
        title="Report sent"
        meta="The person who runs TritonPlan will read it. If you left an email, that's where an answer goes."
        onClose={onClose}
      >
        <div className="mappop__actions">
          <button type="button" className="btn btn--primary" onClick={onClose}>Done</button>
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog label="Report this file" className="gal-wide" title="Report this file" meta={about(file)} onClose={onClose}>
      <form onSubmit={(e) => void send(e)}>
        <Choices label="Reason" rows={REASONS} value={reason} onChange={setReason} />
        <div className="fields">
          <Field label="What should we know?" rows={3} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
          <Field
            label="Email, if you'd like an answer"
            type="email"
            autoComplete="email"
            required={false}
            maxLength={200}
            value={contact}
            onChange={(e) => setContact(e.target.value)}
          />
        </div>
        {error && <Message tone="error">{error}</Message>}
        <div className="mappop__actions">
          <button type="submit" className="btn btn--primary" disabled={!ready || busy}>Send report</button>
        </div>
      </form>
      <p className="mappop__hint gal-hint">This goes to the person who runs TritonPlan. You don't need an account.</p>
    </Dialog>
  );
}
