import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { formatDisplay } from '@triton/shared';
import {
  DEFAULT_GRID,
  MOBILE_GRID,
  gridHeightPx,
  gridStartMinutes,
  gridTotalMinutes,
  hourMarks,
  hourMarkTop,
  layoutWeek,
  visibleDays,
  type MeetingInstance,
  type PositionedBlock,
} from '../lib/layout';
import { shortHour, todayWeekday, weekdayLong } from '../lib/format';
import { CourseBlock } from './CourseBlock';
import { Calendar } from './icons';
import { SkinLayer } from './skins/SkinLayer';

/** Current wall-clock time, refreshed once a minute (drives the now-line + today highlight). */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/**
 * How far under the day canvas the calendar goes on, written to `--cal-foot` on the scroller: to the end of the
 * scroll, which is the lower half of the last hour label, or to the card's bottom edge where the card is taller than
 * the grid (a tall window, a big phone). What has to stand on the calendar's bottom edge runs on by this much and
 * lengthens nothing. `shown`: the grid is on screen.
 */
function useFoot(scroller: RefObject<HTMLElement | null>, shown: boolean): void {
  useLayoutEffect(() => {
    const el = scroller.current;
    const canvas = el?.querySelector('.cal-canvas');
    if (!el || !canvas || typeof ResizeObserver === 'undefined') return;
    let said = '';
    const measure = () => {
      const canvasEnd = canvas.getBoundingClientRect().bottom;
      // Where the scroller stops showing: its box, less a bottom border and a horizontal scrollbar.
      const shownTo = el.getBoundingClientRect().bottom - (el.offsetHeight - el.clientHeight - el.clientTop);
      // The card's empty room under the canvas, counted with the grid scrolled back to the top.
      const room = shownTo - (canvasEnd + el.scrollTop);
      // How far the last hour label hangs out under the canvas: where the scroll ends.
      const lastHour = el.querySelector('.cal-gutter__hour:last-child');
      const overhang = (lastHour?.getBoundingClientRect().bottom ?? canvasEnd) - canvasEnd;
      // Down to a 16th of a px, never up: a hair too much would lengthen the scroll.
      const foot = `${Math.floor(Math.max(0, room, overhang) * 16) / 16}px`;
      if (foot === said) return;
      said = foot;
      el.style.setProperty('--cal-foot', foot);
    };
    measure(); // in the layout effect, before anything paints: what runs on by it is sized once, not twice
    // The canvas moves when the header above it changes height, which no observer of the canvas would hear of.
    const observer = new ResizeObserver(measure);
    for (const watched of [el, canvas, el.querySelector('.cal-head')]) if (watched) observer.observe(watched);
    return () => observer.disconnect();
  }, [scroller, shown]);
}

interface Props {
  instances: MeetingInstance[];
  onOpenCourse: (courseId: string) => void;
  onOpenLocation: (block: PositionedBlock) => void;
  /** A teacher's name was clicked: show the course's Rate My Professors ratings. */
  onOpenInstructor?: (block: PositionedBlock) => void;
  onFocusCourse: (courseId: string) => void;
  /** 'desktop' (default) | mobile 'fit' (whole week in viewport) | mobile 'scroll' (wide snap-scrolling day columns). */
  variant?: 'desktop' | 'fit' | 'scroll';
  onBlockDetail?: (block: PositionedBlock) => void;
}

export function CalendarGrid({
  instances,
  onOpenCourse,
  onOpenLocation,
  onOpenInstructor,
  onFocusCourse,
  variant = 'desktop',
  onBlockDetail,
}: Props) {
  const cfg = variant === 'desktop' ? DEFAULT_GRID : MOBILE_GRID;
  const { byDay, usedDays } = useMemo(() => layoutWeek(instances, cfg), [instances, cfg]);
  const days = useMemo(() => visibleDays(usedDays), [usedDays]);
  const marks = useMemo(() => hourMarks(cfg), [cfg]);
  const height = gridHeightPx(cfg);
  const now = useNow();
  const today = todayWeekday(now);
  const nowOffsetMin = now.getHours() * 60 + now.getMinutes() - gridStartMinutes(cfg);
  const nowInWindow = nowOffsetMin >= 0 && nowOffsetMin <= gridTotalMinutes(cfg);
  const nowTop = nowOffsetMin * cfg.pxPerMinute;
  const scrollRef = useRef<HTMLDivElement>(null);

  const colTemplate =
    variant === 'scroll' ? `repeat(${days.length}, var(--day-col-w))` : `repeat(${days.length}, 1fr)`;

  // Day-scroll mode starts with today at the left edge. Re-arm whenever the
  // scroll view is left or the grid unmounts (empty plan), so entering it —
  // or adding the first course while already in it — scrolls exactly once.
  const hasGrid = instances.length > 0;
  const didAutoScroll = useRef(false);
  useEffect(() => {
    if (variant !== 'scroll' || !hasGrid) {
      didAutoScroll.current = false;
      return;
    }
    if (didAutoScroll.current) return;
    didAutoScroll.current = true;
    const el = scrollRef.current?.querySelector('.cal-col--today');
    el?.scrollIntoView({ inline: 'start', block: 'nearest' });
  }, [variant, hasGrid]);
  useFoot(scrollRef, hasGrid);

  if (instances.length === 0) {
    return (
      <div className="cal-wrap">
        <div className="empty">
          <Calendar size={40} className="empty__mark" strokeWidth={1.4} />
          <div className="empty__title">Your week is open</div>
          <p className="empty__text">
            Bring a course over from the left and pick a section — its meetings drop onto the
            grid here, color-coded and checked for time conflicts.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`cal-wrap${variant !== 'desktop' ? ` cal--${variant}` : ''}`}>
      <div className="cal-scroll" ref={scrollRef}>
        {/* Sticky header INSIDE the scroll container: it then shares the scrollbar
            gutter with the body, so header and body columns always align (classic
            scrollbars shrink the scroll content; a header outside wouldn't shrink). */}
        <div className="cal-head">
          <div className="cal-head__corner" />
          <div className="cal-head__days" style={{ gridTemplateColumns: colTemplate }}>
            {days.map((d) => (
              <div
                key={d}
                className={`cal-head__day${d === today ? ' cal-head__day--today' : ''}`}
              >
                <span className="cal-head__dow">
                  {d}
                  {d === today && <span className="cal-head__today-dot" aria-hidden />}
                </span>
                <span className="sr-only">{weekdayLong(d)}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="cal-grid" style={{ height }}>
          {/* hour gutter */}
          <div className="cal-gutter" style={{ height }}>
            {marks.map((h) => (
              <div
                key={h}
                className="cal-gutter__hour"
                style={{ top: hourMarkTop(h, cfg) }}
              >
                {variant === 'desktop' ? formatDisplay(`${String(h).padStart(2, '0')}:00`) : shortHour(h)}
              </div>
            ))}
          </div>

          {/* day canvas. --day-cols: how many columns it holds, which in the Days view run wider than it does */}
          <div className="cal-canvas" style={{ height, '--day-cols': days.length } as CSSProperties}>
            {/* background columns */}
            <div className="cal-cols" style={{ gridTemplateColumns: colTemplate }}>
              {days.map((d) => (
                <div
                  key={d}
                  className={`cal-col${d === today ? ' cal-col--today' : ''}${
                    d === 'Sat' || d === 'Sun' ? ' cal-col--weekend' : ''
                  }`}
                />
              ))}
            </div>

            {/* horizontal hour lines */}
            <div className="cal-hlines">
              {marks.map((h) => (
                <div
                  key={h}
                  className="cal-hline"
                  style={{ top: hourMarkTop(h, cfg) }}
                />
              ))}
              {marks.slice(0, -1).map((h) => (
                <div
                  key={`half-${h}`}
                  className="cal-hline cal-hline--half"
                  style={{ top: hourMarkTop(h, cfg) + 30 * cfg.pxPerMinute }}
                />
              ))}
            </div>

            {/* the seasonal scene: over the hour lines, under the blocks */}
            <SkinLayer landmark />

            {/* blocks, one absolutely-positioned lane grid per visible day */}
            <div className="cal-cols cal-cols--blocks" style={{ gridTemplateColumns: colTemplate }}>
              {days.map((d) => (
                <div key={d} className="cal-col" style={{ position: 'relative' }}>
                  {byDay[d].map((block) => (
                    <CourseBlock
                      key={block.key}
                      block={block}
                      onOpen={onOpenCourse}
                      onOpenLocation={onOpenLocation}
                      onOpenInstructor={onOpenInstructor}
                      onFocusCourse={onFocusCourse}
                      onDetail={onBlockDetail}
                    />
                  ))}
                  {d === today && nowInWindow && (
                    <div className="cal-nowline" style={{ top: nowTop }} aria-hidden />
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
