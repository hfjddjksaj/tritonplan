import { describe, expect, it } from 'vitest';
import {
  cleanInstructor, courseSlug, instructorKey, isUploadQuarter, normalizeCourse, parseQuarter, quarterLabel, quarterOrder,
} from './gallery.js';

describe('normalizeCourse', () => {
  it('writes one course one way', () => {
    for (const raw of ['math20d', 'MATH-020D', ' MATH 20D ']) expect(normalizeCourse(raw)).toBe('MATH 20D');
    expect(normalizeCourse('PHYS 001CL')).toBe('PHYS 1CL');
    expect(normalizeCourse('MATH 031BH')).toBe('MATH 31BH');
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
    expect(quarterLabel('S126')).toBe('Summer Session I 2026');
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
});

describe('instructorKey', () => {
  it('matches the same person written differently', () => {
    for (const name of ['LEO PORTER', 'Leo M. Porter']) expect(instructorKey(name)).toBe(instructorKey('Leo Porter'));
    expect(instructorKey('José Díaz')).toBe(instructorKey('Jose Diaz'));
  });

  it('keeps different people apart', () => {
    expect(instructorKey('Leo Porter')).not.toBe(instructorKey('Lea Porter'));
    expect(instructorKey('J Porter')).not.toBe(instructorKey('Porter'));
  });
});
