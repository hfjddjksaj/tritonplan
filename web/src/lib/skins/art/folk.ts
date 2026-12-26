// The people of the scenes: one build for everybody, so that a crowd is of a piece from one skin to the next. A skin
// chooses heads, clothes, colours and what the arms do; anything a person holds is painted on afterwards.
import { Px, type Dice } from './px';
import { pick, soft } from './kit';

const DARK_HAIRS = ['#4A3A40', '#3B3540'];
export const SKINS = ['#F9D3B0', '#EDBE94', '#C98F63', '#9A6440'], HAIRS = ['#4A3428', '#2F2B33', '#5B4030', '#7B5236', '#A0714A'], GREY = '#C9CCD6';
const CHEEK = '#F2A08E', TAN = '#B5734C';
/**
 * e hair · h H headwear and its shade · a what is pinned on it · s skin · k eye · c cheek · j J clothes and their shade
 * t collar, sash, knots · w what is worn under them · p P trousers or skirt · b shoes · n apron
 */
export type Who = Record<'e' | 'h' | 'H' | 'a' | 's' | 'k' | 'c' | 'j' | 'J' | 't' | 'w' | 'p' | 'P' | 'b' | 'n', string>;
/** One set of clothes a skin has: the cloth and its shade, the trim, trousers or skirt and its shade. */
export type Outfit = [cloth: string, shade: string, trim: string, lower: string, lowerShade: string];
export function who(r: Dice, [j, J, t, p, P]: Outfit, more: Partial<Who> = {}): Who {
  const s = pick(r, SKINS), hair = pick(r, HAIRS), dark = s === SKINS[2] || s === SKINS[3];
  // Brown hair around a brown face makes two buns look like a bear's ears.
  return {
    e: dark ? DARK_HAIRS[HAIRS.indexOf(hair) % 2] : hair, h: j, H: J, a: t, s, k: '#2B2F3A',
    c: s === SKINS[3] ? '#7E4C30' : s === SKINS[2] ? TAN : CHEEK, j, J, t, w: '#FFFFFF', p, P, b: '#3D3438', n: '#FFFFFF', ...more,
  };
}
/** The line around somebody: a deeper shade of the thing's own colour, never black. */
export const edge = (c: string): string => (c === SKINS[0] || c === SKINS[1] || c === CHEEK ? TAN : soft(c));

/** What is on top, five rows over the face. */
export const HEADS = {
  bare: ['.........', '.........', '.........', '.........', '..eeeee..'],
  bun: ['.........', '...eee...', '...eee...', '....a....', '..eeeee..'],
  buns: ['.........', '.........', '.ee...ee.', '.ee...ee.', '..eeeee..'],
  tall: ['..eee....', '.eeeeea..', '..eeea...', '...ee....', '..eeeee..'], // a court lady's, pinned
  flower: ['.........', '......a..', '.....aHa.', '......ae.', '..eeeee..'],
  cap: ['.........', '.........', '..hhhhh..', '.hhhhhhH.', '.HHHHHHHH'], // with a peak to the right
  knit: ['....a....', '...hhh...', '..hhhhH..', '.hhhhhHH.', '.aaaaaaa.'],
  fur: ['.........', '..hhhhh..', '.hhhhhhH.', 'aaaaaaaaa', 'aaaaaaaaa'], // ear flaps come with the face's own hair
  scarf: ['.........', '..hhhhh..', '.hhhhhhH.', '.hhhhhhHh', '.ttttttth'], // tied behind
  straw: ['.........', '...hhh...', '..hhhhH..', '..ttttt..', 'hhhhhhhHH'],
  scholar: ['..hhhhh..', '..hhhhH..', '..hhhhH..', '.hhhhhhH.', 'hh.eee.hh'],
  chef: ['..www....', '.wwwwww..', '.wwwwwww.', '..wwwww..', '..wwwww..'],
  tie: ['.........', '.........', '..eeeee..', '.eeeeeee.', 'ttttttttt'], // a band round the head
} satisfies Record<string, string[]>;
/** Hair at the brow, the eyes, the cheeks. */
export const FACES = {
  smile: ['.eeeeeee.', '.essssse.', '.eskskse.', '..csssc..'],
  up: ['.eeeeeee.', '.eskskse.', '.essssse.', '..cskkc..'],
  laugh: ['.eeeeeee.', '.eskskse.', '.essssse.', '..ckkkc..'],
  left: ['.eeeeeee.', '.ssssseee', '.ksksssee', '..sscs...'], // three quarters, to the left
} satisfies Record<string, string[]>;
/** From the neck down, seven rows, without the arms. The shoulders are at the second row, columns 1 and 7. */
export const BODIES = {
  jacket: ['..wwwww..', '.jjjtjjJ.', '.jjjtjjJ.', '.jjjtjjJ.', '..jjjjJ..', '..pp.pp..', '..bb.bb..'], // padded, knots down the front
  shirt: ['..jwtwj..', '.jjwtwjJ.', '.jjjtjjJ.', '.jjjjjjJ.', '..jjjjJ..', '..pp.pp..', '..bb.bb..'],
  tee: ['..jsssj..', '.jjjjjjJ.', '.jjtttjJ.', '.jjjjjjJ.', '..pppPP..', '..pp.PP..', '..bb.bb..'],
  apron: ['..jsssj..', '.jnnnnnJ.', '.jnnnnnJ.', '.tnnnnnt.', '..nnnnn..', '..nnnnn..', '..bb.bb..'],
  robe: ['..twtww..', '.jjtwtjJ.', '.jjjttjJ.', '.ttttttt.', '..jjjjJ..', '.jjjjjjJ.', '..b...b..'], // collar crossed, a sash
  skirt: ['..twtww..', '.jjtwtjJ.', '.ttttttt.', '..ppppP..', '.pppppPP.', '.ppppppP.', '..b...b..'], // the skirt from under the arms down
  dress: ['..jsssj..', '.jjjjjjJ.', '..ttttt..', '..jjjjJ..', '.jjjjjjJ.', '.jjjjjjJ.', '..s...s..'],
  sit: ['..jwtwj..', '.jjwtwjJ.', '.jjjtjjJ.', '.jjjjjjJ.', '.pppppppp', '......pp.', '......bb.'], // on something, to the right
} satisfies Record<string, string[]>;
/** Each arm as px from the middle of the body: [columns out, rows down from the shoulders]; the hand comes last. */
export const ARMS = {
  down: [[4, 1], [4, 2]], hip: [[4, 0], [5, 1], [4, 2]], out: [[4, 0], [5, 0], [6, 0]], up: [[4, 0], [5, -1], [5, -2], [6, -3], [6, -4]], high: [
    [4, 0], [4, -1], [5, -2], [5, -3], [5, -4], [5, -5], [5, -6],
  ],
  wave: [[4, 0], [5, 0], [6, -1], [6, -2], [6, -3]], fore: [[4, 1], [5, 1], [6, 0]], hold: [[4, 1], [3, 2], [2, 2]], reach: [[4, 0], [5, -1], [6, -1], [7, -2]], back: [], // behind, or painted by the skin
} satisfies Record<string, number[][]>;
export type Arm = keyof typeof ARMS;

/** A drawing of a grown-up is 15 wide and 18 high, the line around it included; the middle is column WAIST and the feet are on row 16. */
export const WAIST = 7, FEET = 16;
export interface Look {
  head: keyof typeof HEADS; body: keyof typeof BODIES; face?: keyof typeof FACES; left?: Arm; right?: Arm;
  /** room on the right for what is held */
  beside?: number;
  /** painted before the line goes round, and after */
  extra?: (p: Px) => void; over?: (p: Px) => void; line?: (c: string) => string;
}
function arms(p: Px, pal: Who, x: number, y: number, left: Arm, right: Arm, wide: boolean, reach = 0): void {
  for (const [side, arm] of [[-1, left], [1, right]] as const) (ARMS[arm] as number[][]).forEach(([out, down], i, all) => {
    const X = x + side * (out - reach), Y = y + down, hand = i === all.length - 1;
    p.set(X, Y, hand ? pal.s : side < 0 ? pal.j : pal.J);
    if (wide && !hand && i) p.set(X, Y + 1, pal.J); // a sleeve that hangs
  });
}
export function person(pal: Who, { head, body, face = 'smile', left = 'down', right = 'down', beside = 0, extra, over, line = edge }: Look): Px {
  const p = new Px(15 + beside, 18).sprite(HEADS[head], pal, 3, 1).sprite(FACES[face], pal, 3, 6).sprite(BODIES[body], pal, 3, 10);
  if (body === 'tee') {
    const bare = { ...pal, j: pal.s, J: pal.s };
    arms(p, bare, WAIST, 11, left, right, false);
    p.set(WAIST - 4, 11, left === 'back' ? null : pal.j).set(WAIST + 4, 11, right === 'back' ? null : pal.J);
  } else arms(p, pal, WAIST, 11, left, right, body === 'robe' || body === 'skirt');
  extra?.(p); p.outline(line); over?.(p);
  return p;
}

/* A child: 13 wide, 15 high, the middle is column 6 and the feet are on row 13. */
export const KID_WAIST = 6, KID_FEET = 13;
export const KID_HEADS = {
  bare: ['.......', '.......', '..eee..'], buns: ['ee...ee', 'ee...ee', '..eee..'], tuft: ['...a...', '...e...', '..eee..'], cap: ['..hhh..', '.hhhhH.', '.HHHHHH'], knit: ['...a...', '..hhH..', '.hhhhH.'], tiger: ['h.....h', 'hahahah', '.hhahh.'], tails: ['.......', '..eee..', 'aeeeeea'],
} satisfies Record<string, string[]>;
const KID_FACES = {
  smile: ['.eeeee.', '.sssss.', '.sksks.', '.csssc.'], up: ['.eeeee.', '.sksks.', '.sssss.', '.cskkc.'],
  laugh: ['.eeeee.', '.sksks.', '.sssss.', '.ckkkc.'],
} satisfies Record<string, string[]>;
const KID_BODIES = {
  jacket: ['..jtj..', '.jjtjJ.', '..jtJ..', '..p.p..', '..b.b..'], tee: ['..jjJ..', '.jjtjJ.', '..jjJ..', '..p.p..', '..b.b..'],
  dress: ['..jjJ..', '..ttt..', '.jjjjJ.', '.jjjjJ.', '..s.s..'], robe: ['..twt..', '.jjtjJ.', '..ttt..', '..jjJ..', '..b.b..'],
} satisfies Record<string, string[]>;
export interface KidLook { head: keyof typeof KID_HEADS; body: keyof typeof KID_BODIES; face?: keyof typeof KID_FACES; left?: Arm; right?: Arm; beside?: number; extra?: (p: Px) => void; over?: (p: Px) => void; line?: (c: string) => string }
export function kid(pal: Who, { head, body, face = 'smile', left = 'down', right = 'down', beside = 0, extra, over, line = edge }: KidLook): Px {
  const p = new Px(13 + beside, 15).sprite(KID_HEADS[head], pal, 3, 2).sprite(KID_FACES[face], pal, 3, 5).sprite(KID_BODIES[body], pal, 3, 9);
  arms(p, pal, KID_WAIST, 10, left, right, false, 1);
  extra?.(p); p.outline(line); over?.(p);
  return p;
}
