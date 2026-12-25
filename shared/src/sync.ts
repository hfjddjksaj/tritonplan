import type { ApptTimes, CourseOffering, PlanState } from './types.js';

// Wire contract of POST /api/sync and GET /api/state, shared by server and web. Types only (plus one const): no runtime deps.

/**
 * What a putPlan op stores as `data`: one named plan (the web app's NamedPlan), with its PlanState in `plan`.
 * The server otherwise stores it unread; the calendar feed reads `plan` and must not trust it.
 */
export interface StoredPlanDoc {
  id: string;
  name: string;
  plan: PlanState;
  createdAt: string;
  updatedAt: string;
}

export type SyncOp =
  | { op: 'putTerm'; termKey: string; baseVersion: number; data: unknown }
  | { op: 'deleteTerm'; termKey: string; baseVersion: number }
  | { op: 'putPlan'; planId: string; termKey: string; baseVersion: number; data: unknown }
  | { op: 'deletePlan'; planId: string; baseVersion: number }
  | { op: 'putCourses'; courses: CourseOffering[] }
  | { op: 'deleteCourses'; ids: string[] }
  | { op: 'putAppt'; data: ApptTimes[] };
export interface SyncVersions { terms: Record<string, number>; plans: Record<string, number> }
export type SyncResponse =
  | { ok: true; versions: SyncVersions }
  | { ok: false; error: 'conflict'; conflicts: { kind: 'term' | 'plan'; id: string }[] };
/**
 * Appearance choices kept with the account (PUT /api/prefs). A missing key means the default. The server checks
 * only the shape, so whoever reads it decides what a value means. `news` is the id of the last announcement the
 * student closed (web/src/lib/news.ts), kept here so that no other device of theirs shows it again.
 */
export interface UserPrefs { skin?: string; glassFill?: number; glassBlur?: number; news?: string }
export interface StateSnapshot<T = unknown, P = unknown> {
  terms: Record<string, { version: number; data: T }>;
  plans: Record<string, { version: number; termKey: string; data: P }>;
  pool: CourseOffering[];
  appt: ApptTimes[] | null;
  prefs?: UserPrefs | null;
}
// maxAccountBytes is everything one account stores through /api/sync: each doc as stored JSON, plus its keys and
// a fixed charge per row. GET /api/state answers with all of it in one piece, so it also bounds what a single
// answer costs the server.
export const SYNC_LIMITS = { maxOps: 500, maxBodyBytes: 8_000_000, maxDocBytes: 1_000_000, maxAccountBytes: 16_000_000 } as const;
