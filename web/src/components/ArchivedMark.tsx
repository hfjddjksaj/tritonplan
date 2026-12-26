import { Archive } from './icons';
import { tip } from './Tooltip';

/** Beside the name of an archived term, wherever a term is named: a mark, because the word pushed the name onto two lines. */
export function ArchivedMark() {
  return (
    <span className="archmark" role="img" aria-label="Archived" {...tip('Archived: read-only')}>
      <Archive size={12} />
    </span>
  );
}
