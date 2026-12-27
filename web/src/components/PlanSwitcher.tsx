import { useEffect, useMemo, useRef, useState } from 'react';
import type { NamedPlan } from '../lib/plans';
import { pluralize } from '../lib/format';
import { useClickAway } from '../hooks/useClickAway';
import { ChevronDown, Copy, Pencil, Plus, Trash } from './icons';
import { MenuRow } from './MenuRow';
import { usePlanWeeks } from './PlanWeeks';
import { tip } from './Tooltip';

interface Props {
  plans: readonly Pick<NamedPlan, 'id' | 'name' | 'plan'>[];
  activeId: string;
  onSwitch: (id: string) => void;
  onCreate: () => void;
  onRename: (id: string, name: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}

/**
 * The named-plans dropdown in the topbar: switch between plans, start a new
 * one, rename/duplicate/delete. Everything is local data management — no
 * requests, no TSS interaction.
 */
export function PlanSwitcher(props: Props) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  useClickAway(open, wrapRef, () => setOpen(false));

  return (
    <div className="planswitch" ref={wrapRef}>
      <button
        type="button"
        className="planswitch__btn"
        aria-haspopup="menu"
        aria-expanded={open}
        {...tip('Switch, create, or manage plans')}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="eyebrow">Plan</span>
        <span className="planswitch__name">{props.plans.find((p) => p.id === props.activeId)?.name ?? 'Plan'}</span>
        <ChevronDown size={13} strokeWidth={2.2} className="planswitch__chev" />
      </button>
      {open && <PlanMenu {...props} close={() => setOpen(false)} />}
    </div>
  );
}

function PlanMenu({ plans, activeId, onSwitch, onCreate, onRename, onDuplicate, onDelete, close }: Props & { close: () => void }) {
  const weeks = usePlanWeeks(useMemo(() => plans.map((p) => p.plan), [plans]));
  const lastOne = plans.length <= 1;
  // In a list longer than the window the current plan may be below its edge.
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current!.querySelector('[aria-checked="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, []);

  const rename = (id: string, current: string) => {
    const name = window.prompt('Rename plan', current);
    if (name !== null) onRename(id, name);
  };

  const remove = (id: string, name: string) => {
    if (window.confirm(`Delete “${name}”? Courses stay in your browsed list.`)) {
      onDelete(id);
    }
  };

  return (
    <div className="menu menu--left planmenu" role="menu">
      <div className="planmenu__list" ref={list}>
        {plans.map((p, i) => (
          <div key={p.id} className="planmenu__row">
            <MenuRow
              icon={weeks[i]}
              here={p.id === activeId}
              note={p.plan.entries.length > 0 ? `${p.plan.entries.length} ${pluralize(p.plan.entries.length, 'course')}` : 'Empty'}
              onClick={() => {
                onSwitch(p.id);
                close();
              }}
            >
              {p.name}
            </MenuRow>
            <span className="planmenu__acts">
              <button
                type="button"
                className="planmenu__act"
                onClick={() => rename(p.id, p.name)}
                aria-label={`Rename ${p.name}`}
                {...tip('Rename')}
              >
                <Pencil size={14} />
              </button>
              <button
                type="button"
                className="planmenu__act"
                onClick={() => {
                  onDuplicate(p.id);
                  close();
                }}
                aria-label={`Duplicate ${p.name}`}
                {...tip('Duplicate — try another arrangement')}
              >
                <Copy size={14} />
              </button>
              <button
                type="button"
                className="planmenu__act planmenu__act--danger"
                onClick={() => remove(p.id, p.name)}
                disabled={lastOne}
                aria-label={`Delete ${p.name}`}
                {...tip(lastOne ? 'Keep at least one plan' : 'Delete')}
              >
                <Trash size={14} />
              </button>
            </span>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="planmenu__new"
        role="menuitem"
        onClick={() => {
          onCreate();
          close();
        }}
      >
        <Plus size={14} strokeWidth={2.2} /> New plan
      </button>
    </div>
  );
}
