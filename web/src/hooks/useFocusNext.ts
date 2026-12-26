import { useEffect, useState, type RefObject } from 'react';

/**
 * A button that takes a row away goes with it, and the focus would be nowhere. Called with the row's number, this gives it
 * to the button of the row now in that place, or of the last one, or, with none left, to `otherwise`.
 */
export function useFocusNext(box: RefObject<HTMLElement>, buttons: string, otherwise: () => HTMLElement): (row: number) => void {
  const [row, setRow] = useState<number | null>(null);
  useEffect(() => {
    if (row === null) return;
    const left = [...box.current!.querySelectorAll<HTMLElement>(buttons)];
    (left[row] ?? left.at(-1) ?? otherwise()).focus();
    setRow(null);
  }, [row]);
  return setRow;
}
