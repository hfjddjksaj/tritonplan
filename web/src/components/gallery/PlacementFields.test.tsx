import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, StrictMode, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { BLANK, type PlacementDraft, type PlacementProblems } from '../../lib/gallery/placement';
import { resetSuggestionsForTests } from '../../lib/gallery/suggest';
import { Dialog } from '../Dialog';
import { PlacementFields } from './PlacementFields';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = new Date('2026-12-25T12:00:00');
const FOUR = ['Dana Whitfield', 'Leo Porter', 'Ines Caldera', 'Theo Lindqvist'];
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

let container: HTMLDivElement;
let root: Root;
let draft: PlacementDraft;
let asked: string[];
/** By what follows /api/gallery/suggest. */
let answers: Record<string, () => Response | Promise<Response>>;
const onClose = vi.fn();

function Harness({ first, problems = {}, inDialog }: { first?: Partial<PlacementDraft>; problems?: PlacementProblems; inDialog?: boolean }) {
  const [value, setValue] = useState<PlacementDraft>({ ...BLANK, ...first });
  draft = value;
  const fields = <PlacementFields draft={value} problems={problems} onChange={setValue} now={NOW} />;
  return inDialog ? <Dialog label="Question" onClose={onClose}>{fields}</Dialog> : fields;
}

beforeEach(() => {
  vi.useFakeTimers();
  Element.prototype.scrollIntoView = vi.fn(); // not in jsdom
  asked = [];
  answers = {};
  onClose.mockReset();
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const what = decodeURIComponent(url.replace('/api/gallery/suggest', ''));
    asked.push(what);
    return answers[what]?.() ?? json(200, what.startsWith('?') ? { course: null, known: false, instructors: [] } : []);
  }));
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  resetSuggestionsForTests();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const render = (p: Parameters<typeof Harness>[0] = {}) => act(() => root.render(<StrictMode><Harness {...p} /></StrictMode>));
const pause = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));
const inputs = () => [...document.body.querySelectorAll<HTMLInputElement>('input')];
const course = () => inputs()[0]!;
const who = () => inputs()[1]!;
const type = (input: HTMLInputElement, text: string) => act(() => {
  input.focus();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
const press = (key: string, more: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more });
  act(() => { document.activeElement!.dispatchEvent(e); });
  return e;
};
const button = (label: string) =>
  [...document.body.querySelectorAll<HTMLButtonElement>('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent!.trim()) === label);
const click = (label: string) => act(() => button(label)!.click());
const offered = () => [...document.body.querySelectorAll('[role="option"]')].map((o) => o.textContent);
const taught = () => [...document.body.querySelectorAll('.gal-taught button')].map((b) => b.textContent!.trim());
const said = (el: Element) => (el.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join('');

describe('the course', () => {
  it('whole and left alone for 0.4 s, it is asked who taught it, once', async () => {
    answers['?course=MATH-20D'] = () => json(200, { course: 'MATH 20D', known: true, instructors: ['Dana Whitfield', 'Marcus Oyelaran'] });
    render();
    type(course(), 'MATH');
    await pause(1);
    type(course(), 'math 20');
    await pause(0.3);
    type(course(), 'math 20d');
    await pause(0.3);
    expect(asked).toEqual([]);
    await pause(0.1);
    expect(asked).toEqual(['?course=MATH-20D']);
    expect(taught()).toEqual(['Dana Whitfield', 'Marcus Oyelaran']);
    type(course(), 'math 20d ');
    await pause(1);
    type(course(), 'math 20');
    await pause(0.1);
    type(course(), 'math 20d');
    await pause(1);
    expect(asked).toEqual(['?course=MATH-20D']);
    expect(taught()).toEqual(['Dana Whitfield', 'Marcus Oyelaran']);
  });

  it('names of another course are not offered, also when the answer comes late', async () => {
    let answer!: (r: Response) => void;
    answers['?course=MATH-20D'] = () => new Promise((r) => { answer = r; });
    answers['?course=CSE-12'] = () => json(200, { course: 'CSE 12', known: true, instructors: ['Theo Lindqvist'] });
    render({ first: { course: 'MATH 20D' } });
    await pause(1);
    type(course(), 'CSE 12');
    expect(taught()).toEqual([]);
    await pause(1);
    expect(taught()).toEqual(['Theo Lindqvist']);
    answer(json(200, { course: 'MATH 20D', known: true, instructors: ['Dana Whitfield'] }));
    await pause(1);
    expect(taught()).toEqual(['Theo Lindqvist']);
  });

  it('without an answer nothing is offered, and the next one asks again', async () => {
    answers['?course=CSE-12'] = () => json(500, { error: 'server' });
    render({ first: { course: 'CSE 12' } });
    await pause(1);
    expect(taught()).toEqual([]);
    answers['?course=CSE-12'] = () => json(200, { course: 'CSE 12', known: true, instructors: ['Theo Lindqvist'] });
    type(course(), 'CSE 12 ');
    await pause(1);
    expect(taught()).toEqual(['Theo Lindqvist']);
  });

  it('is written as it will be shown once one has moved on; what is no course stays as it was typed', () => {
    render();
    type(course(), 'math-020d');
    expect(draft.course).toBe('math-020d');
    act(() => who().focus());
    expect(draft.course).toBe('MATH 20D');
    type(course(), 'math');
    act(() => who().focus());
    expect(draft.course).toBe('math');
  });
});

describe('who taught it', () => {
  it('one press adds one who taught it before, who is then not offered any more, and the focus goes on', async () => {
    answers['?course=MATH-20D'] = () => json(200, { course: 'MATH 20D', known: true, instructors: ['Dana Whitfield', 'Marcus Oyelaran'] });
    render({ first: { course: 'MATH 20D', instructors: ['Porter, Leo'] } });
    await pause(1);
    act(() => button('Dana Whitfield')!.focus());
    click('Dana Whitfield');
    expect(draft.instructors).toEqual(['Porter, Leo', 'Dana Whitfield']);
    expect(taught()).toEqual(['Marcus Oyelaran']);
    expect(document.activeElement).toBe(button('Marcus Oyelaran'));
    click('Marcus Oyelaran');
    expect(document.body.textContent).not.toContain('Taught it before');
    expect(document.activeElement).toBe(button('Remove Marcus Oyelaran'));
  });

  it('two letters of a name are asked for, the names are offered, and the arrow keys and Enter pick one', async () => {
    answers['/instructors?q=le'] = () => json(200, ['Leo Porter', 'Lea Brandt']);
    render();
    type(who(), 'l');
    await pause(1);
    type(who(), 'l.');
    await pause(1);
    expect(asked).toEqual([]);
    type(who(), 'le');
    await pause(1);
    expect(asked).toEqual(['/instructors?q=le']);
    expect(offered()).toEqual(['Leo Porter', 'Lea Brandt']);
    expect(who().getAttribute('aria-expanded')).toBe('true');
    expect(who().getAttribute('aria-activedescendant')).toBeNull();
    press('ArrowDown');
    press('ArrowDown');
    const active = document.getElementById(who().getAttribute('aria-activedescendant')!)!;
    expect(active.textContent).toBe('Lea Brandt');
    expect(active.getAttribute('aria-selected')).toBe('true');
    press('ArrowDown'); // back to what one has typed
    expect(who().getAttribute('aria-activedescendant')).toBeNull();
    press('ArrowUp');
    expect(press('Enter').defaultPrevented).toBe(true);
    expect(draft).toMatchObject({ instructors: ['Lea Brandt'], typing: '' });
    expect(offered()).toEqual([]);
    expect(document.activeElement).toBe(who());
  });

  it('a press on a name picks it too', async () => {
    answers['/instructors?q=le'] = () => json(200, ['Leo Porter', 'Lea Brandt']);
    render();
    type(who(), 'le');
    await pause(1);
    const option = document.body.querySelector<HTMLElement>('[role="option"]')!;
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    act(() => { option.dispatchEvent(down); });
    expect(down.defaultPrevented).toBe(true); // or the box would lose the focus, and the names would be gone before the click
    act(() => option.click());
    expect(draft.instructors).toEqual(['Leo Porter']);
  });

  it('names are asked for once nobody has typed for 0.4 s', async () => {
    render();
    type(who(), 'le');
    await pause(0.39);
    expect(asked).toEqual([]);
    type(who(), 'leo');
    await pause(0.39);
    expect(asked).toEqual([]);
    await pause(0.02);
    expect(asked).toEqual(['/instructors?q=leo']);
  });

  describe('when other names come while one is at them', () => {
    let answer!: (names: string[]) => Promise<void>;
    beforeEach(async () => {
      answers['/instructors?q=le'] = () => json(200, ['Lea Brandt', 'Leo Porter']);
      answers['/instructors?q=leo'] = () => new Promise((r) => {
        answer = async (names) => {
          r(json(200, names));
          await pause(0);
        };
      });
      render();
      type(who(), 'le');
      await pause(1);
      type(who(), 'leo');
      await pause(1);
      expect(offered()).toEqual(['Lea Brandt', 'Leo Porter']);
    });
    const marked = () => {
      const id = who().getAttribute('aria-activedescendant');
      expect([...document.body.querySelectorAll('[aria-selected="true"]')].map((o) => o.id)).toEqual(id === null ? [] : [id]);
      return id === null ? null : document.getElementById(id)!.textContent;
    };

    it('the arrow keys have led to a name, not to a place in the list', async () => {
      press('ArrowUp');
      expect(marked()).toBe('Leo Porter');
      await answer(['Leo Porter', 'Leon Fischer']);
      expect(marked()).toBe('Leo Porter');
      press('ArrowDown');
      expect(marked()).toBe('Leon Fischer'); // on from where it is now
      press('ArrowUp');
      press('Enter');
      expect(draft).toMatchObject({ instructors: ['Leo Porter'], typing: '' });
    });

    it('a name that is not among them is not marked any more, and Enter enters what was typed', async () => {
      press('ArrowDown');
      expect(marked()).toBe('Lea Brandt');
      await answer(['Leon Fischer', 'Leo Porter']);
      expect(marked()).toBeNull();
      press('Enter');
      expect(draft).toMatchObject({ instructors: ['leo'], typing: '' });
    });

    it('those under the pointer stay until it is lifted', async () => {
      const option = (name: string) => [...document.body.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent === name)!;
      const point = (type: string) => act(() => { option('Lea Brandt').dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true })); });
      point('pointerdown');
      await answer(['Leon Fischer', 'Leo Porter']);
      expect(offered()).toEqual(['Lea Brandt', 'Leo Porter']);
      act(() => option('Lea Brandt').click());
      expect(draft).toMatchObject({ instructors: ['Lea Brandt'], typing: '' });
    });

    it('and no longer than that: scrolling through them, or typing on, is no press', async () => {
      const first = () => document.body.querySelector<HTMLElement>('[role="option"]')!;
      const point = (type: string) => act(() => { first().dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true })); });
      point('pointerdown');
      await answer(['Leon Fischer', 'Leo Porter']);
      point('pointercancel');
      expect(offered()).toEqual(['Leon Fischer', 'Leo Porter']);
      point('pointerdown');
      answers['/instructors?q=leon'] = () => json(200, ['Leona Brandt']);
      type(who(), 'leon');
      await pause(1);
      expect(offered()).toEqual(['Leona Brandt']);
    });
  });

  it('an answer to what was typed before is ignored', async () => {
    let answer!: (r: Response) => void;
    answers['/instructors?q=le'] = () => new Promise((r) => { answer = r; });
    answers['/instructors?q=leo'] = () => json(200, ['Leo Porter']);
    render();
    type(who(), 'le');
    await pause(1);
    type(who(), 'leo');
    await pause(1);
    expect(offered()).toEqual(['Leo Porter']);
    answer(json(200, ['Lea Brandt']));
    await pause(1);
    expect(offered()).toEqual(['Leo Porter']);
    type(who(), '');
    expect(offered()).toEqual([]);
  });

  it('those who are down already are not offered', async () => {
    answers['/instructors?q=le'] = () => json(200, ['Leo Porter', 'Lea Brandt']);
    render({ first: { instructors: ['Leo M. Porter'] } });
    type(who(), 'le');
    await pause(1);
    expect(offered()).toEqual(['Lea Brandt']);
  });

  it('a name that is not offered can be entered, in either order', () => {
    render();
    type(who(), 'Porter, Leo');
    expect(press('Enter').defaultPrevented).toBe(true);
    expect(draft).toMatchObject({ instructors: ['Leo Porter'], typing: '' });
    type(who(), 'leo porter');
    press('Enter');
    expect(draft).toMatchObject({ instructors: ['Leo Porter'], typing: '' });
    expect(press('Enter').defaultPrevented).toBe(false); // nothing to enter: the form's
  });

  it('Enter that ends the writing of a character enters nothing', () => {
    render();
    type(who(), 'Zhang');
    press('Enter', { isComposing: true });
    expect(draft).toMatchObject({ instructors: [], typing: 'Zhang' });
  });

  it('what is no name stays in the box, with its sentence until it is changed', () => {
    render();
    type(who(), '???');
    press('Enter');
    expect(draft).toMatchObject({ instructors: [], typing: '???' });
    expect(said(who())).toBe("Enter the instructor's first and last name.");
    expect(who().getAttribute('aria-invalid')).toBe('true');
    type(who(), '??');
    expect(said(who())).toBe('');
    expect(who().getAttribute('aria-invalid')).toBeNull();
  });

  it('a fifth one is not taken, whichever way', async () => {
    answers['?course=MATH-20D'] = () => json(200, { course: 'MATH 20D', known: true, instructors: ['Marcus Oyelaran'] });
    render({ first: { course: 'MATH 20D', instructors: FOUR } });
    type(who(), 'Lea Brandt');
    press('Enter');
    expect(draft.instructors).toEqual(FOUR);
    expect(said(who())).toBe('Up to 4 instructors.');
    expect(who().getAttribute('aria-invalid')).toBe('true');
    type(who(), '');
    await pause(1);
    click('Marcus Oyelaran');
    expect(draft.instructors).toEqual(FOUR);
    expect(said(who())).toBe('Up to 4 instructors.');
    expect(who().getAttribute('aria-invalid')).toBeNull(); // nothing is wrong with the four
    type(course(), 'MATH 20C');
    expect(said(who())).toBe('Up to 4 instructors.');
    type(course(), 'MATH 20D');
    click('Remove Leo Porter');
    expect(said(who())).toBe('');
    expect(document.activeElement).toBe(button('Remove Ines Caldera'));
    click('Marcus Oyelaran');
    expect(draft.instructors).toEqual(['Dana Whitfield', 'Ines Caldera', 'Theo Lindqvist', 'Marcus Oyelaran']);
  });

  it('a press anywhere on the box is for writing in it', () => {
    render({ first: { instructors: ['Leo Porter'] } });
    const press = (el: Element) => act(() => el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })));
    press(document.querySelector('.gal-who__one')!);
    expect(document.activeElement).not.toBe(who());
    press(document.querySelector('.gal-who__box')!);
    expect(document.activeElement).toBe(who());
  });

  it('taking the last one away leaves the focus at the box', () => {
    render({ first: { instructors: ['Leo Porter'] } });
    expect(who().placeholder).toBe('Add another');
    click('Remove Leo Porter');
    expect(draft.instructors).toEqual([]);
    expect(document.activeElement).toBe(who());
    expect(who().placeholder).toBe('First and last name');
  });

  it('Escape puts the names away and leaves the dialog open; another one closes that', async () => {
    answers['/instructors?q=le'] = () => json(200, ['Leo Porter']);
    render({ inDialog: true });
    type(who(), 'le');
    await pause(1);
    press('Escape');
    expect(offered()).toEqual([]);
    expect(onClose).not.toHaveBeenCalled();
    press('ArrowDown'); // and to the first of them
    expect(offered()).toEqual(['Leo Porter']);
    expect(document.getElementById(who().getAttribute('aria-activedescendant')!)!.textContent).toBe('Leo Porter');
    press('Escape');
    press('Escape');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('the names go when one goes on, and what was typed stays', async () => {
    answers['/instructors?q=le'] = () => json(200, ['Leo Porter']);
    render();
    type(who(), 'le');
    await pause(1);
    act(() => course().focus());
    expect(offered()).toEqual([]);
    expect(draft.typing).toBe('le');
  });

  it("a phone's keyboard does not hide the names: the box goes up to the top when there is no room under it", async () => {
    answers['/instructors?q=le'] = () => json(200, ['Leo Porter']);
    answers['/instructors?q=leo'] = () => json(200, ['Leo Porter', 'Leona Brandt']);
    const up = vi.spyOn(Element.prototype, 'scrollIntoView');
    vi.stubGlobal('visualViewport', { height: 400, offsetTop: 0 });
    const bottom = vi.spyOn(Element.prototype, 'getBoundingClientRect');
    bottom.mockReturnValue({ top: 200, bottom: 390 } as DOMRect);
    render();
    type(who(), 'le');
    await pause(1);
    expect(up).not.toHaveBeenCalled();
    bottom.mockReturnValue({ top: 250, bottom: 440 } as DOMRect);
    type(who(), 'leo');
    await pause(1);
    expect(up.mock.contexts.map((el) => (el as Element).className)).toEqual(['field gal-who']);
    expect(up).toHaveBeenCalledWith({ block: 'start' });
  });
});

it('each field says what is wrong with it', () => {
  render({ problems: { course: 'One.', quarter: 'Two.', instructors: 'Three.' } });
  const wrong = [...container.querySelectorAll('[aria-invalid="true"]')];
  expect(wrong.map(said)).toEqual(['One.', 'Two.', 'Three.']);
});
