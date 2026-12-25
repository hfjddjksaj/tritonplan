import { useCallback, useEffect, useState } from 'react';
import { lockedForGuest, usePlan } from './hooks/usePlan';
import { useIsMobile } from './hooks/useIsMobile';
import { useApptTimes } from './hooks/useApptTimes';
import { Topbar } from './components/Topbar';
import { PlanSwitcher } from './components/PlanSwitcher';
import { ApptCapsule } from './components/ApptCapsule';
import { SyncBanner } from './components/SyncBanner';
import { ExtensionUpdateNote } from './components/ExtensionUpdateNote';
import { AccountMenu } from './components/AccountMenu';
import { ShareMenu } from './components/ShareMenu';
import { GuestBanner } from './components/GuestBanner';
import { PlannerBody, type CampusOpen } from './components/PlannerBody';
import { TermSwitcher } from './components/TermSwitcher';
import { Check } from './components/icons';
import { TooltipLayer } from './components/Tooltip';
import { AppearanceDialog } from './components/skins/AppearanceDialog';
import { SkinProvider } from './components/skins/SkinProvider';
import { displayTermLabel, termKey } from './lib/terms';
import { TermOpenBanner } from './components/TermOpenBanner';
import type { CloudBoot } from './lib/cloud/boot';
import { installUnloadGuard } from './lib/cloud/engine';

const noop = () => {};

const OLD_LINK = 'That link is from an older version of TritonPlan and no longer opens.';
const PREFS_NOT_SAVED = "Couldn't save your appearance settings. Try again.";
/** Toasts that are not good news: no tick beside them. */
const UNTICKED = new Set([OLD_LINK, PREFS_NOT_SAVED]);

export default function App({
  boot,
  initialFlash,
  onSignIn = noop,
}: {
  boot: CloudBoot;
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

  // Once per boot: Root remounts App with a new boot on refocus, and the old
  // engine's listeners must not outlive it.
  useEffect(() => installUnloadGuard(boot.engine), [boot.engine]);
  useEffect(() => boot.prefs.onSaveFailed(() => flash(PREFS_NOT_SAVED)), [boot.prefs, flash]);
  // The unload guard sends waiting plan edits as the page is hidden, which may be the last it hears; so does this.
  useEffect(() => {
    const onHidden = () => { if (document.visibilityState === 'hidden') void boot.prefs.flush(); };
    document.addEventListener('visibilitychange', onHidden);
    return () => document.removeEventListener('visibilitychange', onHidden);
  }, [boot.prefs]);
  const flushAll = useCallback(async () => {
    await Promise.all([boot.engine.flush(), boot.prefs.flush()]);
  }, [boot]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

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
              plans={ctl.plans.map((p) => ({ id: p.id, name: p.name, count: p.plan.entries.length }))}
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
            boot.me && <AccountMenu me={boot.me} terms={ctl.termsState} sharePlans={ctl.plans} onFlash={flash} flush={flushAll} />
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

        {toast && (
          <div className="toast" role="status">
            {!UNTICKED.has(toast) && <Check size={16} className="toast__check" />} {toast}
          </div>
        )}

        {/* One bubble for the whole app — every `tip(...)` in the tree renders here.
            Last, so it portals out from above everything else that mounted. */}
        <TooltipLayer />
      </div>
    </SkinProvider>
  );
}
