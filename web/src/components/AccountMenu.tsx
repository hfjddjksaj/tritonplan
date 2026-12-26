import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchCalendar, type CalendarState, type Me } from '../lib/cloud/api';
import { saveBeforeLeaving } from '../lib/leave';
import { nav } from '../lib/nav';
import { BUG_REPORT_URL } from '../lib/brand';
import { AccountMenuFrame, MenuRow } from './AccountMenuFrame';
import { Bug, Calendar, Download, Link, Palette } from './icons';
import { ShareFriendsDialog, type SharablePlan } from './share/ShareFriendsDialog';
import { CalendarDialog, calendarNeedsPick, calendarRow } from './CalendarDialog';
import { useSkin } from './skins/SkinProvider';
import type { TermsState } from '../lib/terms-state';

/** The planner's account menu. */
export function AccountMenu({
  me,
  gallery = false,
  terms,
  sharePlans,
  onFlash,
  flush,
}: {
  me: Me;
  gallery?: boolean;
  /** The student's plans, so the calendar item can tell when a term still needs a pick. */
  terms: TermsState;
  /** The plans of the term on screen, which New share offers. */
  sharePlans: SharablePlan[];
  onFlash: (msg: string) => void;
  /** Sends unsaved edits and appearance settings now. */
  flush: () => Promise<void>;
}) {
  const [dialog, setDialog] = useState<'calendar' | 'share' | null>(null);
  const [cal, setCal] = useState<CalendarState | null>(null);
  const skin = useSkin();

  // On mount, on opening the menu (Share may have changed a pick) and after the dialog saves; never per render.
  const liveRef = useRef(true);
  const refreshCalendar = useCallback(async () => {
    const c = await fetchCalendar();
    if (c && liveRef.current) setCal(c);
  }, []);
  useEffect(() => {
    liveRef.current = true;
    void refreshCalendar();
    return () => { liveRef.current = false; };
  }, [refreshCalendar]);
  // Only subscribers get nudged: someone who never made a link has no calendar to keep current.
  // The dialog picks for the term on screen, so the dot speaks for that term too.
  const calendarDot = cal !== null && cal.https !== null && calendarNeedsPick(calendarRow(terms), cal);

  /** The file the old site's move page offers when its hand-off fails; /migrate takes it. */
  async function importBackup() {
    await saveBeforeLeaving(flush);
    nav.assign('/migrate');
  }

  return (
    <AccountMenuFrame
      me={me}
      gallery={gallery}
      onFlash={onFlash}
      flush={flush}
      outTo={() => '/'}
      onOpen={() => void refreshCalendar()}
      rows={(choose) => (
        <>
          <MenuRow icon={<Calendar size={13} />} onClick={choose(() => setDialog('calendar'))}>
            Calendar subscription
            {calendarDot && <span className="menu__dot" aria-label="needs attention" />}
          </MenuRow>
          <MenuRow icon={<Link size={13} />} onClick={choose(() => setDialog('share'))}>
            Share with friends
          </MenuRow>
          {skin?.canEdit && (
            <MenuRow icon={<Palette size={13} />} onClick={choose(skin.openAppearance)}>
              Appearance
            </MenuRow>
          )}
          <div className="menu__div" role="separator" />
          <MenuRow icon={<Download size={13} />} onClick={choose(importBackup)}>
            Import from old TritonPlan
          </MenuRow>
          <MenuRow icon={<Bug size={13} />} href={BUG_REPORT_URL} onClick={choose(() => {})}>
            Report a bug
          </MenuRow>
        </>
      )}
    >
      {dialog === 'calendar' && (
        <CalendarDialog
          terms={terms}
          onClose={() => setDialog(null)}
          onFlash={onFlash}
          onChanged={() => void refreshCalendar()}
        />
      )}
      {dialog === 'share' && (
        <ShareFriendsDialog plans={sharePlans} onClose={() => setDialog(null)} onCopied={onFlash} />
      )}
    </AccountMenuFrame>
  );
}
