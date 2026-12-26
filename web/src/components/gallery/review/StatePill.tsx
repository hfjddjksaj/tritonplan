/** What a file is called in, for the owner alone. */
import type { FileState } from '../../../lib/gallery/file';
import '../../../styles/review.css';

export const STATES: Record<FileState, [label: string, look: string]> = {
  checking: ['Being checked', 'gold'],
  held: ['Held', 'gold'],
  asking: ['Waiting for its uploader', 'gold'],
  shown: ['In the gallery', 'ok'],
  hidden: ['Hidden', 'gold'],
  blocked: ['Taken down', 'danger'],
  refused: ['Refused', 'danger'],
  failed: ['Failed', 'danger'],
};

export function StatePill({ state }: { state: FileState }): JSX.Element {
  const [label, look] = STATES[state];
  return <span className={`pill pill--${look}`}>{label}</span>;
}
