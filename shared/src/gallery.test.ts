import { describe, expect, it } from 'vitest';
import {
  cleanInstructor, cleanTitle, courseSlug, instructorKey, isUploadQuarter, normalizeCourse, parseQuarter, quarterLabel, quarterOrder,
} from './gallery.js';

describe('normalizeCourse', () => {
  it('writes one course one way', () => {
    for (const raw of ['math20d', 'MATH-020D', ' MATH 20D ']) expect(normalizeCourse(raw)).toBe('MATH 20D');
    expect(normalizeCourse('PHYS 001CL')).toBe('PHYS 1CL');
    expect(normalizeCourse('MATH 031BH')).toBe('MATH 31BH');
  });

  it('reads whatever a page or a phone puts between subject and number', () => {
    for (const raw of ['MATH   20D', 'MATH\u00a020D', 'MATH\t \u202f20D', 'MATH\u201020D', 'MATH\u2011020D', 'MATH - 20D', 'MATH\u200b20D', '\u202aMATH 20\u00adD\u202c']) {
      expect(normalizeCourse(raw), JSON.stringify(raw)).toBe('MATH 20D');
    }
  });

  it('takes no longer over a long gap than over a long word', () => {
    const started = performance.now();
    for (const gap of [' ', '-', ' -']) expect(normalizeCourse(`MATH${gap.repeat(200_000)}x`)).toBeNull();
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it('refuses what is not a course', () => {
    for (const raw of ['20D', 'MATH', 'MATH 000', '<b> 1']) expect(normalizeCourse(raw)).toBeNull();
  });

  it('gives a slug for URLs', () => {
    expect(courseSlug('MATH 20D')).toBe('MATH-20D');
  });
});

describe('quarters', () => {
  it('reads a calendar-year code', () => {
    expect(parseQuarter('WI27')).toEqual({ season: 'WI', year: 2027 });
    for (const code of ['WI2027', 'XX27', '']) expect(parseQuarter(code)).toBeNull();
  });

  it('names a quarter', () => {
    expect(quarterLabel('WI27')).toBe('Winter 2027');
    expect(quarterLabel('S126')).toBe('Summer I 2026');
    expect(quarterLabel('S226')).toBe('Summer II 2026');
  });

  it('sorts in time order', () => {
    const sorted = ['FA26', 'WI27', 'S126', 'SP26', 'WI26'].sort((a, b) => quarterOrder(a) - quarterOrder(b));
    expect(sorted).toEqual(['WI26', 'SP26', 'S126', 'FA26', 'WI27']);
  });

  it('takes uploads from 2015 through next calendar year', () => {
    const now = new Date('2026-12-24T12:00:00Z');
    expect(['FA14', 'WI15', 'FA27', 'WI28', 'XX27'].map((q) => isUploadQuarter(q, now))).toEqual([false, true, true, false, false]);
  });
});

describe('cleanInstructor', () => {
  it('turns "Last, First" round and collapses spaces', () => {
    expect(cleanInstructor('Porter,  Leo')).toBe('Leo Porter');
    expect(cleanInstructor('  leo   porter ')).toBe('leo porter');
  });

  it('keeps names in any script and their punctuation', () => {
    for (const name of ['José Díaz', "Mary-Jane O'Neil Jr.", '王小明']) expect(cleanInstructor(name)).toBe(name);
    expect(cleanInstructor('Jose\u0301 Di\u0301az')).toBe('José Díaz');
    expect(cleanInstructor('Conan O\u2019Brien')).toBe("Conan O'Brien");
  });

  it('refuses what is not a name', () => {
    for (const raw of ['', 'a'.repeat(101), 'http://x', 'Porter, Leo, Jr', 'Porter,', '...', 'Leo2']) {
      expect(cleanInstructor(raw)).toBeNull();
    }
    expect(cleanInstructor('a'.repeat(100))).toBe('a'.repeat(100));
  });

  it('leaves out what cannot be seen, and refuses a name of nothing else', () => {
    // A zero-width space from a web page, a soft hyphen, a filler that counts as a letter, a joiner, an override.
    expect(cleanInstructor('\u200bLeo Por\u00adter\u3164')).toBe('Leo Porter');
    expect(cleanInstructor('Jose\u034f\u0301 \u202eDi\u0301az\u202c')).toBe('José Díaz');
    for (const raw of ['\u3164', '\u115f\u1160', '\uffa0 \uffa0', '\u200b', '\u202e']) expect(cleanInstructor(raw), JSON.stringify(raw)).toBeNull();
  });
});

describe('cleanTitle', () => {
  it('collapses white space and leaves out what cannot be seen', () => {
    expect(cleanTitle('  Lecture\u00a0 1:\n tides ')).toBe('Lecture 1: tides');
    expect(cleanTitle('Lec\u200bture\u202e 1\u3164')).toBe('Lecture 1');
    for (const title of ['1', '?', 'Übung 3', '第一講', '\u{1F30A}']) expect(cleanTitle(title)).toBe(title);
  });

  it('is empty when nothing in it can be seen', () => {
    for (const raw of ['', ' \u3000 ', '\u200b', '\u202e\u2066', '\u3164\u115f', '\u2800', '\u0301', '\ue000']) {
      expect(cleanTitle(raw), JSON.stringify(raw)).toBe('');
    }
  });
});

describe('instructorKey', () => {
  it('matches the same person written differently', () => {
    for (const name of ['LEO PORTER', 'Leo M. Porter', 'Leo M.Porter', 'Leo M.K.Porter']) expect(instructorKey(name), name).toBe(instructorKey('Leo Porter'));
    expect(instructorKey('José Díaz')).toBe(instructorKey('Jose Diaz'));
    expect(instructorKey('Conan O\u2019Brien')).toBe(instructorKey("Conan O'Brien"));
    expect(instructorKey('L.Porter')).toBe(instructorKey('L. Porter'));
  });

  it('keeps different people apart', () => {
    expect(instructorKey('Leo Porter')).not.toBe(instructorKey('Lea Porter'));
    expect(instructorKey('J Porter')).not.toBe(instructorKey('Porter'));
  });
});
