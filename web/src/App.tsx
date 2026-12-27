import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { lockedForGuest, usePlan } from './hooks/usePlan';
import { useIsMobile } from './hooks/useIsMobile';
import { useApptTimes } from './hooks/useApptTimes';
import { PREFS_NOT_SAVED, usePrefsSaved } from './hooks/usePrefsSaved';
import { Topbar } from './components/Topbar';
import { PlanSwitcher } from './components/PlanSwitcher';
import { ApptCapsule } from './components/ApptCapsule';
import { SyncBanner } from './components/SyncBanner';
import { ExtensionUpdateNote } from './components/ExtensionUpdateNote';
import { AccountMenu } from './components/AccountMenu';
import { accountInitial } from './components/AccountMenuFrame';
import { ShareMenu } from './components/ShareMenu';
import { GuestBanner } from './components/GuestBanner';
import { PlannerBody, type CampusOpen } from './components/PlannerBody';
import { TermSwitcher } from './components/TermSwitcher';
import { News } from './components/News';
import { Toast } from './components/Toast';
import { TooltipLayer } from './components/Tooltip';
import { AppearanceDialog } from './components/skins/AppearanceDialog';
import { SkinProvider } from './components/skins/SkinProvider';
import { saveBeforeLeaving } from './lib/leave';
import { nav } from './lib/nav';
import { newsDue } from './lib/news';
import { displayTermLabel, termKey } from './lib/terms';
import { TermOpenBanner } from './components/TermOpenBanner';
import type { CloudBoot } from './lib/cloud/boot';
import { installUnloadGuard } from './lib/cloud/engine';

const noop = () => {};

const OLD_LINK = 'That link is from an older version of TritonPlan and no longer opens.';
/** Toasts that are not good news: no tick beside them. */
const UNTICKED = new Set([OLD_LINK, PREFS_NOT_SAVED]);

export default function App({
  boot,
  gallery = false,
  initialFlash,
  onSignIn = noop,
}: {
  boot: CloudBoot;
  /** The server has a gallery to go to. */
  gallery?: boolean;
  initialFlash?: string;
  /** Signed out (no `boot.me`): what the banner's Sign in button and every edit do. */
  onSignIn?: () => void;
}) {
  const [toast, setToast] = useState<string | null>(initialFlash ?? null);
  const flash = useCallback((msg: string) => {
    setToast(msg);
  }, []);
  const oldLink = useCallback(() => flash(OLD_LINK), [flash]);

  const own = usePlan(boot, oldLink);
  const ctl = own.guest ? lockedForGuest(own, onSignIn) : own;
  const upcoming = ctl.upcomingTerm;
  const isMobile = useIsMobile();
  const appt = useApptTimes(boot);
  const [campus, setCampus] = useState<CampusOpen>(null);
  // Asked for from the account menu and from the scene behind the calendars, which are far apart in the tree.
  const [restyling, setRestyling] = useState(false);
  const openAppearance = useCallback(() => setRestyling(true), []);

  // Closed counts for the rest of this page even if it could not be saved.
  const [newsClosed, setNewsClosed] = useState(false);
  const prefs = useSyncExternalStore(boot.prefs.subscribe, boot.prefs.get);
  // One dialog at a time: a course on its way in from TSS is asked about first.
  const free = boot.me !== null && !newsClosed && !restyling && !campus && !ctl.pendingAdd;
  const news = free ? newsDue(prefs, gallery, new Date()) : null;
  const closeNews = () => {
    setNewsClosed(true);
    boot.prefs.set({ news: news!.pages.at(-1) });
  };

  // Once per boot: Root remounts App with a new boot on refocus, and the old
  // engine's listeners must not outlive it.
  useEffect(() => installUnloadGuard(boot.engine), [boot.engine]);
  usePrefsSaved(boot.prefs, flash);
  const flushAll = useCallback(async () => {
    await Promise.all([boot.engine.flush(), boot.prefs.flush()]);
  }, [boot]);

  const handleReset = useCallback(() => {
    if (ctl.plan.entries.length === 0) return;
    if (window.confirm('Remove every course from the plan? Browsed courses stay.')) {
      ctl.resetPlan();
      flash('Plan cleared');
    }
  }, [ctl, flash]);

  return (
    <SkinProvider store={boot.prefs} seed={boot.seed} openAppearance={openAppearance}>
      <div className={`app${isMobile ? ' app--mobile' : ''}`}>
        <Topbar
          gallery={gallery}
          beforeLeaving={() => saveBeforeLeaving(flushAll)}
          termSlot={
            <TermSwitcher
              terms={ctl.termList}
              activeKey={ctl.activeTermKey}
              activeLabel={displayTermLabel(ctl.viewPlan.term)}
              archived={ctl.archived}
              onSwitch={ctl.switchTerm}
              onCreate={ctl.createTerm}
            />
          }
          units={ctl.units}
          readOnly={ctl.readOnly || ctl.guest}
          planSwitcher={
            !ctl.guest && (
            <PlanSwitcher
              plans={ctl.plans}
              activeId={ctl.activePlanId}
              onSwitch={ctl.switchPlan}
              onCreate={ctl.createNewPlan}
              onRename={ctl.renamePlan}
              onDuplicate={ctl.duplicatePlan}
              onDelete={ctl.deletePlan}
            />
            )
          }
          apptSlot={<ApptCapsule appt={appt} term={ctl.viewPlan.term} />}
          accountSlot={
            // Signed out, the banner under the top bar carries the Sign in button.
            boot.me && (
              <AccountMenu
                me={boot.me}
                gallery={gallery}
                terms={ctl.termsState}
                sharePlans={ctl.plans}
                onFlash={flash}
                flush={flushAll}
              />
            )
          }
          shareSlot={
            // Into the calendar go the account's own plans: not signed out.
            !ctl.guest && (
              <ShareMenu
                term={ctl.viewPlan.term}
                plans={ctl.plans.map((p) => ({ id: p.id, name: p.name, count: p.plan.entries.length }))}
                activeId={ctl.activePlanId}
                archived={ctl.archived}
                flush={boot.engine.flush}
                onFlash={flash}
              />
            )
          }
          onReset={handleReset}
          onOpenMap={() => setCampus({})}
        />
        <SyncBanner engine={boot.engine} />
        {/* For students upgrading from the old extension, who all have an account to sign in to. */}
        {!ctl.guest && <ExtensionUpdateNote />}
        {upcoming && !ctl.guest && !ctl.termsState.terms[termKey(upcoming)] && (
          <TermOpenBanner
            term={upcoming}
            activeLabel={displayTermLabel(ctl.viewPlan.term)}
            onCreate={() => ctl.createTerm(upcoming)}
          />
        )}
        {ctl.guest && <GuestBanner onSignIn={onSignIn} />}
        <PlannerBody ctl={ctl} campus={campus} setCampus={setCampus} />
        {restyling && <AppearanceDialog onClose={() => setRestyling(false)} />}
        {boot.me && news && (
          <News
            {...news}
            initial={accountInitial(boot.me)}
            onClose={closeNews}
            onOpenAppearance={() => {
              closeNews();
              openAppearance();
            }}
            onOpenGallery={() => {
              closeNews();
              void saveBeforeLeaving(flushAll).then(() => nav.assign('/gallery'));
            }}
          />
        )}

        <Toast text={toast} ticked={toast !== null && !UNTICKED.has(toast)} onDone={() => setToast(null)} />

        {/* One bubble for the whole app — every `tip(...)` in the tree renders here.
            Last, so it portals out from above everything else that mounted. */}
        <TooltipLayer />
      </div>
    </SkinProvider>
  );
}
