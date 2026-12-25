import { useEffect, useRef, useState } from 'react';
import type { PlanEntry, SectionOption } from '@triton/shared';
import { colorsForHue, hueFromEntryColor } from '../lib/colors';
import { relativeTime } from '../lib/format';
import { courseFull } from '../lib/seats';
import { OptionPicker } from './OptionPicker';
import { PrereqPopover } from './PrereqPopover';
import { BookedSectionPopover } from './BookedSectionPopover';
import { Trash, External, WarnCircle, WarnTriangle } from './icons';
import { tip } from './Tooltip';
import { RmpButton } from './RmpButton';

interface Props {
  entry: PlanEntry;
  index: number;
  conflicted: boolean;
  /** Not the student's own editable plan (an archived term, a shared plan): no removing. Sections stay fixed unless `shared`. */
  readOnly?: boolean;
  /** A plan opened from a share link: read-only, except that its sections stay switchable. */
  shared?: boolean;
  /** Bumped when this course's calendar block is clicked — expand sections and scroll here. */
  focusNonce?: number | undefined;
  onSelect: (optionId: string) => void;
  onRemove: () => void;
  onOpenTss: () => void;
  /** Open the selected section's booking page; absent when no link can be built. */
  onBook?: () => void;
  /** User has confirmed enrollment — supersedes the "Full" seat-count treatment. */
  booked: boolean;
  /** TSS has the student in this course's WAITLIST queue, not enrolled. Mutually
   *  exclusive with `booked` in practice; if both arrive, enrolled wins. */
  waitlisted?: boolean;
  /** TSS itself reported this course as booked, whatever the student marked here.
   *  Only used to surface the disagreement; `booked` alone decides how the card reads. */
  bookedByTss?: boolean;
  /** The package TSS says was booked, when it is NOT the one selected here
   *  (e.g. "P-002-004"). Absent whenever they agree or nothing is certain. */
  bookedOption?: Pick<SectionOption, 'id' | 'code'>;
  onToggleBooked?: () => void;
}

export function CourseCard({ entry, index, conflicted, readOnly = false, shared = false, focusNonce, onSelect, onRemove, onOpenTss, onBook, booked, waitlisted = false, bookedByTss = false, bookedOption, onToggleBooked }: Props) {
  const hue = hueFromEntryColor(entry.color, index);
  const c = colorsForHue(hue);
  const { course } = entry;
  // Enrolled beats queued: if TSS somehow reports both, the enrolment is the one
  // that tells the student what to do next.
  const queued = waitlisted && !booked;
  // A shared plan is read-only except for its sections.
  const sectionsFixed = readOnly && !shared;
  // Every section is taken. Says so next to the code, where the eye lands first —
  // unless the user is booked or holding a place in the queue, in which case a
  // 0-seat count is not news to them.
  const full = !booked && !queued && courseFull(course);
  // Section list starts tucked away — long option lists otherwise dominate the rail.
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const [flash, setFlash] = useState(false);
  // React re-inserts nodes to re-order them, and a re-inserted node replays its
  // CSS animation. The entry animation is for arriving, so it is retired once run.
  const [entered, setEntered] = useState(false);
  const [prereqsOpen, setPrereqsOpen] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const rootRef = useRef<HTMLElement | null>(null);

  // Re-render once a minute so the "seats Xm ago" staleness label keeps aging
  // while the tab sits open.
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!course.capturedAt) return;
    const t = setInterval(() => setTick((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, [course.capturedAt]);
  const freshness = course.capturedAt ? relativeTime(course.capturedAt) : '';

  useEffect(() => {
    if (focusNonce === undefined) return;
    setSectionsOpen(true);
    setFlash(true);
    // Scroll after the expanded sections have been laid out.
    const raf = requestAnimationFrame(() => {
      rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    const t = setTimeout(() => setFlash(false), 1300);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, [focusNonce]);

  return (
    <section
      ref={rootRef}
      data-course-id={course.id}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget && e.animationName === 'card-in') setEntered(true);
      }}
      className={`course-card${entered ? ' course-card--entered' : ''}${conflicted ? ' course-card--conflict' : ''}${full ? ' course-card--full' : ''}${flash ? ' course-card--flash' : ''}`}
      style={{
        ['--c-spine' as string]: c.spine,
        ['--c-border' as string]: c.border,
        ['--c-text' as string]: c.text,
      }}
    >
      <div className="course-card__head">
        <div className="course-card__head-main">
          {/* Line 1 is identity + status: code, then every badge that describes
              this course's standing. Nothing actionable lives here. */}
          <div className="course-card__codeline">
            <span className="course-card__code">{course.courseCode}</span>
            {booked ? (
              <span className="tag tag--booked" {...tip('You are enrolled in this course')}>
                Enrolled
              </span>
            ) : queued ? (
              /* Not enrolled, but holding a place — its own word and its own colour,
                 because "Full" says the door is shut and "Enrolled" says you are through
                 it, and this is neither. Which PLACE in the queue is deliberately not
                 said anywhere, badge or tooltip: TSS states a number, but it moves as
                 other students drop, TSS's own My Courses page never prints it, and
                 what the student can act on is "you are not in yet". */
              <span
                className="tag tag--waitlisted"
                {...tip("TSS has you on this course's waitlist. You are not enrolled.")}
              >
                Waitlisted
              </span>
            ) : (
              full && (
                <span className="tag tag--full" {...tip('Every section of this course is full')}>
                  Full
                </span>
              )
            )}
            {/* TSS has you on a DIFFERENT package than the one on the grid. Its own
                mark, beside the standing badge rather than inside it: a caveat
                crammed into another badge reads as decoration on that badge, and at
                13px it read as a smudge. It opens the explanation rather than only
                hovering it — one character can't carry the sentence, and a tooltip is
                mouse-only. The explanation carries the fix: one click there puts
                the plan on the package TSS has.

                One slot, two states, and the shape says which. Red circle: you are
                ENROLLED somewhere else, and the plan is wrong about a fact. Amber
                triangle: you are QUEUED somewhere else, the same disagreement one
                step earlier and nothing to fix yet. Each takes the colour of the
                badge beside it — Enrolled green, Waitlisted amber — so the pair reads
                as one statement instead of two. Both states answer from the same
                capture: My Courses writes the package into `EventPackageAbbr` on a
                waitlisted row exactly as on a booked one (fixture rows 4 and 5,
                captured live 2026-08-21). */}
            {(booked || queued) && bookedOption && (
              <button
                type="button"
                className={`tag tag--alert${queued ? ' tag--alert-queued' : ''}`}
                onClick={() => setAlertOpen(true)}
                aria-label={
                  queued
                    ? `Waitlisted section differs: TSS has you queued for ${bookedOption.code}`
                    : `Enrolled section differs: TSS has ${bookedOption.code}`
                }
                {...tip(
                  queued
                    ? `TSS has you queued for ${bookedOption.code}, not the section on this plan. Click for details.`
                    : `TSS has you in ${bookedOption.code}, not the section on this plan. Click for details.`,
                )}
              >
                {/* Two shapes, two sizes, both measured. The circle takes 14 — an even
                    size in the badge's even content box, whole pixels either side (see
                    the note on WarnCircle). The triangle takes 13, which is its size at
                    the other place a student meets it (`WaitlistOnlyMark`) and what
                    holds the two marks at one optical weight: a triangle is wider at
                    its base than a circle of equal height, so 14 gives it 10.6% more
                    ink and 1.16px less air in the identical plate and reads as the
                    louder of the two — backwards for the state where nothing is wrong
                    yet. 13 lands its ink at 10.60px against the circle's 10.50px. The
                    even/odd rule does not decide it: at neither size do this glyph's
                    ink margins fall on whole pixels (2.59px at 14, 3.05px at 13), so
                    the only whole-pixel thing 14 buys is an invisible box edge. The
                    optical nudge the triangle needs and the circle does not lives on
                    .tag--alert-queued svg. */}
                {queued ? <WarnTriangle size={13} /> : <WarnCircle size={14} />}
              </button>
            )}
          </div>
          <div className="course-card__title">{course.title}</div>
          {/* Facts about the course, not controls — in the button row the units would
              read as a fifth thing to click. Conflict stays down here with them rather
              than up on the code line, where a third badge wraps and shoves the title. */}
          {(course.units !== undefined || conflicted) && (
            <div className="course-card__facts">
              {course.units !== undefined && (
                <span className="tag tag--units mono">{course.units} units</span>
              )}
              {conflicted && <span className="tag tag--conflict">Conflict</span>}
            </div>
          )}
        </div>
        <div className="course-card__side">
          {!readOnly && (
            <button
              type="button"
              className="course-card__remove"
              onClick={onRemove}
              aria-label={`Remove ${course.courseCode}`}
              {...tip(`Remove ${course.courseCode}`)}
            >
              <Trash size={15} />
            </button>
          )}
          {freshness && (
            <span
              className="course-card__fresh"
              {...tip(
                `Seat counts are from when this course was last browsed in TSS (${new Date(course.capturedAt!).toLocaleString()}).` +
                  // Browsing TSS refreshes the student's own copy of a course, never a shared plan's.
                  (shared ? '' : ' Open it in TSS to refresh them.'),
              )}
            >
              seats {freshness}
            </span>
          )}
        </div>
      </div>
      {/* Two rows of two, each row its own flex line. Written as rows rather than a
          two-column grid so the pair always sits shoulder to shoulder: a grid column
          is as wide as the widest button in it, which left a hole beside the short
          ones. Leaving TSS is the top row, working on the plan is the bottom. */}
      <div className="course-card__actions">
        <div className="course-card__actionrow">
          <button
            type="button"
            className="course-card__tss"
            onClick={onOpenTss}
            {...tip(`Open ${course.courseCode} in TSS`)}
          >
            open in TSS <External size={11} strokeWidth={2.2} />
          </button>
          {onBook && (
            <button
              type="button"
              className="course-card__tss"
              onClick={onBook}
              {...tip(`Go to booking for the selected ${course.courseCode} section`)}
            >
              book section <External size={11} strokeWidth={2.2} />
            </button>
          )}
        </div>
        <div className="course-card__actionrow">
          <button
            type="button"
            className="course-card__tss"
            onClick={() => setPrereqsOpen(true)}
            {...tip(`Enrollment requirements for ${course.courseCode}`)}
          >
            prerequisites
          </button>
          <RmpButton course={course} selectedOptionId={entry.selectedOptionId} accent={{ text: c.text, spine: c.spine }} />
          {/* Manual marking exists for courses TSS has not spoken about. Once it
              reports one, there is nothing here to decide — enrolment is its fact, not
              a preference — and the toggle would only offer a way to contradict it
              that no enrolled student wants. */}
          {onToggleBooked && !bookedByTss && !queued && (
            <button
              type="button"
              className="course-card__tss"
              onClick={onToggleBooked}
              {...tip(
                booked
                  ? `Unmark ${course.courseCode} as enrolled`
                  : `Mark ${course.courseCode} as enrolled — you're in, so a 0-seat count doesn't apply to you`,
              )}
            >
              {booked ? 'unmark' : 'mark enrolled'}
            </button>
          )}
        </div>
      </div>
      <OptionPicker
        course={course}
        selectedOptionId={entry.selectedOptionId}
        onSelect={onSelect}
        readOnly={sectionsFixed}
        shared={shared}
        booked={booked}
        collapsed={!sectionsOpen}
        onToggle={() => setSectionsOpen((v) => !v)}
      />
      {prereqsOpen && (
        <PrereqPopover
          course={course}
          accent={{ text: c.text, spine: c.spine }}
          onOpenTss={onOpenTss}
          onClose={() => setPrereqsOpen(false)}
        />
      )}
      {alertOpen && bookedOption && (
        <BookedSectionPopover
          courseCode={course.courseCode}
          booked={bookedOption.code}
          queued={queued}
          selected={course.options.find((o) => o.id === entry.selectedOptionId)?.code}
          accent={{ text: c.text, spine: c.spine }}
          onChange={
            sectionsFixed
              ? undefined
              : () => {
                  setAlertOpen(false);
                  onSelect(bookedOption.id);
                }
          }
          onClose={() => setAlertOpen(false)}
        />
      )}
    </section>
  );
}
