import type { Deps } from './app';
import { openDb, type Db } from './db/db';
import { openGallery } from './gallery/access';
import { createMemoryMailer } from './mail/mailer';

/** The least that passes for a page image: a start, a frame header with this size, then `tail`. */
export function jpegBytes(width = 1700, height = 2200, tail: string | Buffer = ''): Buffer {
  const head = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 0, 0, 0, 1, 1, 0x11, 0]);
  head.writeUInt16BE(height, 7);
  head.writeUInt16BE(width, 9);
  return Buffer.concat([head, Buffer.from(tail)]);
}

/** The ID of the UCSD Google account that goes with an address in the tests. */
export const ucsdSubOf = (email: string): string => `ucsd-of-${email}`;

/** Whoever has a UCSD address in these tests has confirmed it with UCSD Google, as the gallery asks of everybody. */
export function confirmIfUcsd(db: Db, userId: string, email: string): void {
  if (email.endsWith('@ucsd.edu')) openGallery(db, userId, ucsdSubOf(email));
}

type TestDeps = Deps & { mailer: ReturnType<typeof createMemoryMailer> };

/** Fresh in-memory deps for route tests; override any field per test. */
export function testDeps(over: Partial<Deps> = {}): TestDeps {
  return {
    db: openDb(':memory:'),
    config: {
      port: 0,
      host: '127.0.0.1',
      origin: 'https://tritonplan.cn',
      dbPath: ':memory:',
      cookieSecure: true,
      googleClientId: 'test-google-id',
      googleClientSecret: 'test-google-secret',
      rmpRefresh: false,
      gallery: { enabled: true, filesDir: '', queueDir: '', ownerEmail: 'owner@ucsd.edu', anthropicKey: '' },
      mail: { transport: 'memory', from: 'TritonPlan <noreply@tritonplan.cn>' },
    },
    mailer: createMemoryMailer(),
    now: () => new Date('2026-01-15T12:00:00.000Z'),
    fetch: () => Promise.reject(new Error('fetch not stubbed in this test')),
    freeBytes: () => 40e9,
    ...over,
  } as TestDeps;
}
