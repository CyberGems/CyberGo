import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { createPortal } from 'react-dom';
import type { Item, PublicSettings } from '@shared/types';
import { MAX_SNOOZE_MINUTES } from '@shared/schedule';
import { copyOf, type Copy } from '../i18n';
import { duePhrase, dueState, shortDuePhrase } from '../lib/format';
import { playAlert, stopAlert } from '../lib/sound';
import { applyTheme } from '../themes';
import TitleBar from './TitleBar';
import TextContextMenu from './TextContextMenu';
import Tooltip from './Tooltip';
import DialogPanel from './Dialog';
import LockScreen from './LockScreen';
import { EnterGlyph, EscHint, useModalKeys } from './ModalKeys';
import { useListSelection } from '../hooks/useListSelection';
import { useContextMenuKeyboard } from '../hooks/useContextMenuKeyboard';
import {
  BellRing, CalendarDays, Check, CheckCircle2, CheckCheck, ChevronDown, Clock3, ExternalLink,
  Info, ListChecks, ListTodo, ListX, MoreHorizontal, Pin, SlidersHorizontal, Timer,
  Trash2, VolumeX, X, XCircle,
} from 'lucide-react';

/** Which reminders the list shows. */
type ReminderFilter = 'all' | 'overdue' | 'task' | 'event';

/** How late a reminder is, from the least to the most. */
type Gravity = 0 | 1 | 2 | 3;

function dueTime(item: Item): number {
  const t = new Date(item.occurrenceAt || item.nextFireAt || '').getTime();
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : t;
}

/** The day a reminder belongs to, counted from today. */
function dayOffset(item: Item): number | null {
  const iso = item.occurrenceAt || item.nextFireAt;
  if (!iso) return null;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const day = new Date(at.getFullYear(), at.getMonth(), at.getDate());
  return Math.round((day.getTime() - start.getTime()) / 86_400_000);
}

/** How late a reminder is. The color of the row tells it at a glance. */
function gravityOf(item: Item): Gravity {
  const iso = item.occurrenceAt || item.nextFireAt;
  if (!iso) return 0;
  const at = new Date(iso).getTime();
  if (Number.isNaN(at)) return 0;
  const hours = (Date.now() - at) / 3_600_000;
  if (hours <= 0) return 0;
  if (hours < 24) return 1;
  if (hours < 72) return 2;
  return 3;
}

/**
 * Runs a request that nobody waits for.
 *
 * A failure has to be reported, otherwise it disappears without a word and
 * the interface looks like it did something it did not.
 */
function detach(promise: Promise<unknown>, what: string) {
  promise.catch((err) => console.error(`CyberGo could not ${what}`, err));
}

export default function RemindersWindow() {
  const api = window.cyberGoAPI;
  const [items, setItems] = useState<Item[]>([]);
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [locked, setLocked] = useState(false);
  const [hasPassword, setHasPassword] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pulse, setPulse] = useState<string[]>([]);
  const [previewMode, setPreviewMode] = useState(false);
  const previewModeRef = useRef(false);
  const [contextMenu, setContextMenu] = useState<{ ids: string[]; x: number; y: number } | null>(null);
  const reminderMenuRef = useRef<HTMLDivElement>(null);
  useContextMenuKeyboard({
    isOpen: Boolean(contextMenu),
    menuRef: reminderMenuRef,
    onClose: () => setContextMenu(null),
  });
  const [fieldMenuOpen, setFieldMenuOpen] = useState(false);
  const [moreMenu, setMoreMenu] = useState<{ x: number; y: number } | null>(null);
  const [confirm, setConfirm] = useState<null | 'dismiss-all' | 'snooze-all'>(null);
  const [filter, setFilter] = useState<ReminderFilter>('all');
  const [snoozeFor, setSnoozeFor] = useState<null | { scope: 'selection' | 'all'; anchor: HTMLElement | null }>(null);
  const [amount, setAmount] = useState(8);
  const [unit, setUnit] = useState<'minutes' | 'hours' | 'days'>('hours');
  const [, setNow] = useState(() => Date.now());
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const pulseTimer = useRef<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const copy = copyOf(settings?.language);

  async function reload(pulseIds: string[] = []) {
    const [due, boot] = await Promise.all([api.dueReminders(), api.getBootstrap()]);
    // A preview can arrive while this initial reload is in flight. Do not let
    // the empty real-data response overwrite the demo items.
    if (previewModeRef.current) return;
    setPreviewMode(false);
    setItems(due);
    if (!due.length) stopAlert();
    setSettings(boot.settings);
    setLocked(boot.locked);
    setHasPassword(boot.hasPassword);
    applyTheme(boot.settings.theme, boot.settings.tint, boot.settings.colorIntensity);
    setSelectedIds((previous) => {
      const valid = previous.filter((id) => due.some((item) => item.id === id));
      const pulsed = pulseIds.filter((id) => due.some((item) => item.id === id));
      if (pulsed.length) return pulsed;
      if (valid.length) return valid;
      return due[0] ? [due[0].id] : [];
    });
    if (pulseIds.length) {
      setPulse(pulseIds);
      if (pulseTimer.current) window.clearTimeout(pulseTimer.current);
      pulseTimer.current = window.setTimeout(() => {
        pulseTimer.current = null;
        setPulse([]);
      }, 1600);
    }
  }

  // Latest-value ref: the subscription registers once but calls the current reload.
  const reloadRef = useRef(reload);
  useEffect(() => {
    reloadRef.current = reload;
  });

  useEffect(() => {
    const offData = api.onDataChanged(() => void reloadRef.current());
    const off = api.onReminderUpdate((payload) => {
      previewModeRef.current = false;
      void reloadRef.current(payload.pulseIds);
      if (payload.sound) void playAlert();
    });
    const offPreview = api.onReminderPreview((payload) => {
      previewModeRef.current = true;
      setItems(payload.items);
      setSettings(payload.settings);
      setLocked(false);
      setHasPassword(true);
      setPreviewMode(true);
      setSelectedIds(payload.items[0] ? [payload.items[0].id] : []);
      setPulse([]);
      stopAlert();
      applyTheme(payload.settings.theme, payload.settings.tint, payload.settings.colorIntensity);
    });
    void reloadRef.current();
    return () => {
      offData();
      off();
      offPreview();
      if (pulseTimer.current) {
        window.clearTimeout(pulseTimer.current);
        pulseTimer.current = null;
      }
    };
  }, [api]);

  useEffect(() => {
    const close = () => {
      setContextMenu(null);
      setMoreMenu(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('mousedown', close);
    window.addEventListener('keydown', escape);
    window.addEventListener('blur', close);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', escape);
      window.removeEventListener('blur', close);
    };
  }, []);

  // Keep relative due phrases ("in 5 min", "overdue by ...") fresh while the window
  // stays open. A light 30s tick is enough for minute-level precision.
  useEffect(() => {
    if (!items.length || previewMode) return;
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [items.length, previewMode]);

  // Most urgent first: overdue items lead (oldest overdue at the top), then the
  // nearest upcoming ones. Items without a resolvable date sink to the bottom.
  const orderedItems = useMemo(
    () => [...items].sort((a, b) => dueTime(a) - dueTime(b)),
    [items],
  );

  const visibleItems = useMemo(() => {
    if (filter === 'overdue') return orderedItems.filter((item) => (dayOffset(item) ?? 0) < 0);
    if (filter === 'task') return orderedItems.filter((item) => item.kind === 'task');
    if (filter === 'event') return orderedItems.filter((item) => item.kind === 'event');
    return orderedItems;
  }, [orderedItems, filter]);

  /**
   * The window is as tall as the reminders it shows, until the user gives it
   * a size of their own. From that moment the size they chose is the one
   * that is used.
   */
  useEffect(() => {
    if (!api.fitReminderWindow) return;
    const frame = window.requestAnimationFrame(() => {
      const body = bodyRef.current;
      const list = listRef.current;
      if (!body || !list) return;
      const chrome = Array.from(body.children).reduce((total, child) => {
        if (child === list) return total;
        const height = (child as HTMLElement).offsetHeight;
        return total + (height || 0);
      }, 0);
      const wanted = chrome + list.scrollHeight + 10;
      // The bar of the window is above the body, and it is part of the height.
      const app = body.parentElement;
      const bar = app ? app.offsetHeight - body.offsetHeight : 0;
      if (wanted > 0) void api.fitReminderWindow(bar + wanted);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [visibleItems.length, items.length, api]);

  const overdueCount = useMemo(
    () => orderedItems.filter((item) => (dayOffset(item) ?? 0) < 0).length,
    [orderedItems],
  );

  /** The visible reminders, split in the days they belong to. */
  const groups = useMemo(() => {
    const out: { id: string; label: string; items: Item[] }[] = [];
    for (const item of visibleItems) {
      const offset = dayOffset(item);
      const id = offset == null ? 'later' : offset < 0 ? 'overdue' : offset === 0 ? 'today' : offset === 1 ? 'tomorrow' : offset <= 6 ? 'week' : 'later';
      const label = id === 'overdue' ? copy.groupOverdue
        : id === 'today' ? copy.groupToday
          : id === 'tomorrow' ? copy.groupTomorrow
            : id === 'week' ? copy.groupWeek : copy.groupLater;
      const last = out[out.length - 1];
      if (last && last.id === id) last.items.push(item);
      else out.push({ id, label, items: [item] });
    }
    return out;
  }, [visibleItems, copy]);

  const selectedItems = orderedItems.filter((item) => selectedIds.includes(item.id));
  const current = selectedItems[0] ?? null;
  const hasSingleSelection = selectedItems.length === 1;
  const allSelected = visibleItems.length > 0 && selectedIds.length === visibleItems.length;
  const minutes = amount * (unit === 'hours' ? 60 : unit === 'days' ? 1440 : 1);
  const allTasks = selectedItems.length > 0 && selectedItems.every((item) => item.kind === 'task');
  const oldest = orderedItems[0] ?? null;

  function toggleSelectAll() {
    setSelectedIds(allSelected ? [] : visibleItems.map((item) => item.id));
  }

  useModalKeys(Boolean(confirm), {
    esc: () => setConfirm(null),
    enter: () => {
      if (confirm === 'dismiss-all') detach(api.dismissAll(), 'dismiss every reminder');
      if (confirm === 'snooze-all') {
        for (const item of items) detach(api.snooze(item.id, minutes), 'snooze the reminder');
      }
      setConfirm(null);
    },
  });

  // A modal or a popup menu owns the keyboard while it is open, so the list
  // shortcuts must not run behind it: ArrowDown, Space, Delete and Enter
  // would act on the list at the same time as on the menu.
  const listShortcutsOff = previewMode
    || Boolean(confirm)
    || Boolean(snoozeFor)
    || Boolean(moreMenu)
    || Boolean(contextMenu)
    || fieldMenuOpen;

  const selection = useListSelection({
    listRef,
    rows: visibleItems,
    selected: selectedIds,
    disabled: listShortcutsOff,
    onChange: setSelectedIds,
    onActivate: (item) => detach(api.openItem(item.id), 'open the item'),
    onDelete: () => {
      for (const item of selectedItems) detach(api.dismiss(item.id), 'dismiss the reminder');
    },
    contextMenu: true,
  });

  /**
   * The menu of the right button.
   *
   * A right click on a reminder that is not picked picks it. On one that is
   * already picked, the whole selection is what the menu acts on.
   */
  function showContextMenu(event: ReactMouseEvent<HTMLElement>, id: string) {
    event.preventDefault();
    event.stopPropagation();
    const ids = selectedIds.includes(id) ? selectedIds : [id];
    if (!selectedIds.includes(id)) setSelectedIds([id]);
    const width = 220;
    const height = 220;
    setContextMenu({
      ids,
      x: Math.max(8, Math.min(event.clientX, window.innerWidth - width - 8)),
      y: Math.max(8, Math.min(event.clientY, window.innerHeight - height - 8)),
    });
  }

  function runContextAction(action: 'open' | 'complete' | 'dismiss' | 'delete' | 'dismiss-all') {
    const menu = contextMenu;
    setContextMenu(null);
    if (!menu) return;
    if (action === 'dismiss-all') {
      setConfirm('dismiss-all');
      return;
    }
    const picked = items.filter((item) => menu.ids.includes(item.id));
    if (!picked.length) return;
    if (action === 'open') {
      if (picked.length !== 1) return;
      detach(api.openItem(picked[0].id), 'open the item');
      return;
    }
    for (const item of picked) {
      if (action === 'complete') detach(api.completeItem(item.id), 'complete the item');
      if (action === 'dismiss') detach(api.dismiss(item.id), 'dismiss the reminder');
      if (action === 'delete') detach(api.deleteItem(item.id), 'delete the item');
    }
  }

  /** The picked reminders can only be marked as done when all of them are tasks. */
  function canCompleteContext(ids: string[]): boolean {
    const picked = items.filter((item) => ids.includes(item.id));
    return picked.length > 0 && picked.every((item) => item.kind === 'task' && !item.completedAt);
  }

  /** The actions of the footer always work on the whole selection. */
  function actOnSelection(what: 'open' | 'dismiss' | 'complete') {
    if (previewMode || !selectedItems.length) return;
    if (what === 'open') {
      if (!hasSingleSelection) return;
      detach(api.openItem(current!.id), 'open the item');
      return;
    }
    for (const item of selectedItems) {
      if (what === 'dismiss') detach(api.dismiss(item.id), 'dismiss the reminder');
      if (what === 'complete') detach(api.completeItem(item.id), 'complete the item');
    }
  }

  /** The snooze menu acts on the selection, or on every reminder. */
  function snoozeTargets(): Item[] {
    return snoozeFor?.scope === 'all' ? items : selectedItems;
  }

  function snoozeEverything(minutesToSnooze: number) {
    for (const item of snoozeTargets()) {
      detach(api.snooze(item.id, minutesToSnooze), 'snooze the reminder');
    }
    setSnoozeFor(null);
  }

  function snoozeEverythingUntilTomorrow() {
    for (const item of snoozeTargets()) {
      detach(api.snoozeTomorrow(item.id), 'snooze the reminder');
    }
    setSnoozeFor(null);
  }

  /**
   * The content of the reminders does not show while the session is locked.
   *
   * The window shows the lock instead, so the reminder is announced without
   * leaving the agenda on the screen. The user can unlock right there.
   */
  const showLock = locked && settings?.lockLevel !== 'visible';

  const filters: { id: ReminderFilter; label: string }[] = [
    { id: 'all', label: copy.filterAll },
    { id: 'overdue', label: copy.filterOverdue },
    { id: 'task', label: copy.filterTasks },
    { id: 'event', label: copy.filterEvents },
  ];

  return (
    <div className="reminder-app">
      <TitleBar
        title={showLock ? copy.remindersLockedTitle : copy.remindersTitle}
        windowLabels={{ minimize: copy.minimize, maximize: copy.maximize, restore: copy.restore, close: copy.closeWindow }}
      />
      <div className="reminder-body" ref={bodyRef}>
        {showLock ? (
          <LockScreen
            copy={copy}
            hint={settings?.passwordHint ?? ''}
            method={settings?.authMethod ?? 'password'}
            hasPassword={hasPassword}
            compact
          />
        ) : (
        <>
        {previewMode && (
          <div className="reminder-preview-banner" role="status">
            <Info size={15} />
            <span><strong>{copy.previewBannerTitle}.</strong> {copy.previewBannerBody}</span>
          </div>
        )}
        {!items.length ? (
          <div className="reminder-empty">
            <div>
              <div className="reminder-empty-icon"><CheckCircle2 size={22} /></div>
              <h2>{copy.noPending}</h2>
              <p>{copy.noPendingBody}</p>
            </div>
          </div>
        ) : (
          <>
            <header className="reminder-head">
              <div className="reminder-heading">
                <span className="reminder-mark"><BellRing size={15} /></span>
                <h1>{copy.remindersTitle}</h1>
                <span className="reminder-count">{items.length}</span>
                {overdueCount > 0 && (
                  <Tooltip label={`${overdueCount} ${copy.overdueCount}`} placement="bottom">
                    <span className="reminder-count is-overdue">
                      {overdueCount} {copy.overdueCount}
                    </span>
                  </Tooltip>
                )}
              </div>
              <div className="reminder-head-actions">
                <Tooltip label={allSelected ? copy.clearSelection : copy.selectAll} placement="bottom">
                  <button
                    type="button"
                    className={`head-action ${allSelected ? 'active' : ''}`}
                    aria-pressed={allSelected}
                    aria-label={allSelected ? copy.clearSelection : copy.selectAll}
                    onClick={toggleSelectAll}
                  >
                    {allSelected ? <ListX size={15} /> : <ListChecks size={15} />}
                  </button>
                </Tooltip>
                <Tooltip label={copy.stopSound} placement="bottom">
                  <button type="button" className="head-action" onClick={stopAlert} aria-label={copy.stopSound}><VolumeX size={15} /></button>
                </Tooltip>
                <Tooltip label={copy.moreActions} placement="bottom">
                  <button
                    type="button"
                    className={`head-action ${moreMenu ? 'active' : ''}`}
                    aria-label={copy.moreActions}
                    aria-expanded={Boolean(moreMenu)}
                    onClick={(event) => {
                      const rect = event.currentTarget.getBoundingClientRect();
                      setMoreMenu((current) => (current ? null : { x: rect.right - 180, y: rect.bottom + 6 }));
                    }}
                  >
                    <MoreHorizontal size={15} />
                  </button>
                </Tooltip>
                <Tooltip label={copy.alwaysOnTop} placement="bottom">
                  <button
                    type="button"
                    className={`head-action ${settings?.reminderAlwaysOnTop ? 'active' : ''}`}
                    aria-pressed={settings?.reminderAlwaysOnTop ?? true}
                    aria-label={copy.alwaysOnTop}
                    onClick={() => void api.setAlwaysOnTop(!(settings?.reminderAlwaysOnTop ?? true))}
                  >
                    <Pin size={15} />
                  </button>
                </Tooltip>
                <Tooltip label={`${copy.multiSelectHint} · ${copy.dragSelectHint} · ${copy.keyboardHint}`} placement="bottom">
                  <button type="button" className="head-action" aria-label={copy.keyboardHint}><Info size={15} /></button>
                </Tooltip>
              </div>
            </header>

            <div className="reminder-filters" role="group" aria-label={copy.filters}>
              {filters.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className={`chip ${filter === entry.id ? 'on' : ''}`}
                  aria-pressed={filter === entry.id}
                  onClick={() => setFilter(entry.id)}
                >
                  {entry.label}
                </button>
              ))}
            </div>

            <div
              className="reminder-list"
              role="listbox"
              aria-multiselectable="true"
              aria-label={copy.remindersTitle}
              ref={listRef}
              onMouseDown={selection.onPointerDown}
              onClick={(event) => {
                // The click that ends a drag is not a click on the dead room
                // of the list.
                if (selection.consumeClick()) return;
                // A click on the dead room of the list takes the selection
                // away, the same room the list of the main window has: rows
                // and buttons are not dead room.
                const target = event.target as HTMLElement;
                if (target.closest('[data-id], button')) return;
                if (target.closest('.reminder-list')) setSelectedIds([]);
              }}
            >
              {groups.map((group) => (
                <div className="reminder-group" key={group.id} role="group" aria-label={group.label}>
                  <div className="reminder-group-head">
                    <span>{group.label}</span>
                    <span className="reminder-group-count">{group.items.length}</span>
                  </div>
                  {group.items.map((item) => {
                    const state = dueState(item.occurrenceAt || item.nextFireAt) ?? 'future';
                    const selected = selectedIds.includes(item.id);
                    const inDrag = selection.hits.includes(item.id);
                    const gravity = gravityOf(item);
                    return (
                      <div
                        key={item.id}
                        data-id={item.id}
                        ref={(el) => { rowRefs.current[item.id] = el; }}
                        role="option"
                        aria-selected={selected}
                        tabIndex={0}
                        className={`reminder-row urgency-${state} gravity-${gravity} ${selected ? 'selected' : ''} ${inDrag ? 'in-drag' : ''} ${pulse.includes(item.id) ? 'pulse' : ''}`}
                        onClick={(event) => {
                          if (selection.consumeClick()) return;
                          selection.select(item.id, event.ctrlKey || event.metaKey, event.shiftKey);
                        }}
                        onDoubleClick={() => {
                          if (!previewMode) detach(api.openItem(item.id), 'open the item');
                        }}
                        onContextMenu={(event) => showContextMenu(event, item.id)}
                      >
                        <span className="reminder-row-icon">
                          {item.kind === 'event' ? <CalendarDays size={14} /> : <ListTodo size={14} />}
                        </span>
                        <span className="reminder-row-title subject">{item.title}</span>
                        <span className="reminder-row-due">{shortDuePhrase(item.occurrenceAt || item.nextFireAt, copy)}</span>
                        <span className="reminder-row-actions" onClick={(event) => event.stopPropagation()}>
                          <Tooltip label={copy.min10} placement="top">
                            <button type="button" className="row-action" disabled={previewMode} aria-label={`${copy.snoozeFor}: ${copy.min10}`} onClick={() => detach(api.snooze(item.id, 10), 'snooze the reminder')}>
                              <Clock3 size={14} />
                            </button>
                          </Tooltip>
                          {item.kind === 'task' && (
                            <Tooltip label={copy.markComplete} placement="top">
                              <button type="button" className="row-action" disabled={previewMode} aria-label={copy.markComplete} onClick={() => detach(api.completeItem(item.id), 'complete the item')}>
                                <CheckCircle2 size={14} />
                              </button>
                            </Tooltip>
                          )}
                          <Tooltip label={copy.dismiss} placement="top">
                            <button type="button" className="row-action" disabled={previewMode} aria-label={copy.dismiss} onClick={() => detach(api.dismiss(item.id), 'dismiss the reminder')}>
                              <X size={14} />
                            </button>
                          </Tooltip>
                        </span>
                      </div>
                    );
                  })}
                </div>
              ))}
              {selection.marquee && (
                <div
                  className="drag-marquee"
                  aria-hidden="true"
                  style={{
                    left: selection.marquee.left,
                    top: selection.marquee.top,
                    width: selection.marquee.width,
                    height: selection.marquee.height,
                  }}
                />
              )}
              {visibleItems.length === 0 && (
                <p className="reminder-filter-empty">{copy.noPendingBody}</p>
              )}
              <div className="reminder-summary">
                <div className="reminder-summary-line">
                  <strong>{items.length}</strong> {copy.remindersTitle.toLowerCase()}
                  {overdueCount > 0 && <span className="reminder-summary-overdue"> · {overdueCount} {copy.overdueCount}</span>}
                </div>
                {oldest && (
                  <p className="reminder-summary-oldest">
                    {copy.oldestReminder}: {shortDuePhrase(oldest.occurrenceAt || oldest.nextFireAt, copy)}
                  </p>
                )}
                <div className="reminder-summary-actions">
                  <button
                    type="button"
                    className="btn"
                    disabled={previewMode || !items.length}
                    onClick={(event) => setSnoozeFor({ scope: 'all', anchor: event.currentTarget })}
                  >
                    <Timer size={13} />{copy.snoozeAll}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={previewMode || !items.length}
                    onClick={() => setConfirm('dismiss-all')}
                  >
                    <XCircle size={13} />{copy.dismissAll}
                  </button>
                </div>
              </div>
            </div>

            {selectedItems.length > 0 && (
              <div className="reminder-inspector">
                <div className="reminder-inspector-info">
                  <span className={`reminder-inspector-icon ${current ? `urgency-${dueState(current.occurrenceAt || current.nextFireAt) ?? 'future'}` : 'is-empty'}`}>
                    {current
                      ? (current.kind === 'event' ? <CalendarDays size={15} /> : <ListTodo size={15} />)
                      : <BellRing size={15} />}
                  </span>
                  <span className="reminder-inspector-title">
                    {selectedItems.length > 1
                      ? `${selectedItems.length} ${copy.selectedItems}`
                      : current
                        ? current.title
                        : copy.pickReminder}
                  </span>
                  {selectedItems.length === 1 && current && (
                    <span className={`reminder-inspector-due urgency-${dueState(current.occurrenceAt || current.nextFireAt) ?? 'future'}`}>
                      {duePhrase(current.occurrenceAt || current.nextFireAt, copy)}
                    </span>
                  )}
                </div>
                <div className="reminder-inspector-actions">
                  <Tooltip label={copy.openItem} placement="top">
                    <button
                      type="button"
                      className="inspector-action"
                      disabled={previewMode || !hasSingleSelection}
                      aria-label={copy.openItem}
                      onClick={() => actOnSelection('open')}
                    >
                      <ExternalLink size={14} />
                    </button>
                  </Tooltip>
                  <Tooltip label={copy.snoozeFor} placement="top">
                    <button
                      type="button"
                      className={`inspector-action ${snoozeFor?.scope === 'selection' ? 'active' : ''}`}
                      disabled={previewMode || !selectedItems.length}
                      aria-label={copy.snoozeFor}
                      aria-expanded={snoozeFor?.scope === 'selection'}
                      onClick={(event) => setSnoozeFor({ scope: 'selection', anchor: event.currentTarget })}
                    >
                      <Timer size={14} />
                      <ChevronDown size={11} />
                    </button>
                  </Tooltip>
                  {allTasks && (
                    <Tooltip label={copy.markComplete} placement="top">
                      <button
                        type="button"
                        className="inspector-action"
                        disabled={previewMode || !selectedItems.length}
                        aria-label={copy.markComplete}
                        onClick={() => actOnSelection('complete')}
                      >
                        <CheckCircle2 size={14} />
                      </button>
                    </Tooltip>
                  )}
                  <Tooltip label={copy.dismiss} placement="top">
                    <button
                      type="button"
                      className="inspector-action"
                      disabled={previewMode || !selectedItems.length}
                      aria-label={copy.dismiss}
                      onClick={() => actOnSelection('dismiss')}
                    >
                      <X size={14} />
                    </button>
                  </Tooltip>
                  <span className="reminder-selection-count">
                    <CheckCheck size={13} />
                    {selectedItems.length}
                  </span>
                </div>
              </div>
            )}
          </>
        )}
        </>
        )}
      </div>

      {snoozeFor && (
        <SnoozeMenu
          copy={copy}
          anchor={snoozeFor.anchor}
          amount={amount}
          unit={unit}
          onAmount={setAmount}
          onUnit={setUnit}
          onPreset={(value) => {
            if (value === 'tomorrow') snoozeEverythingUntilTomorrow();
            else snoozeEverything(value);
          }}
          onCustom={(value) => {
            for (const item of snoozeTargets()) detach(api.snooze(item.id, value), 'snooze the reminder');
            setSnoozeFor(null);
          }}
          onClose={() => setSnoozeFor(null)}
        />
      )}

      {moreMenu && (
        <div
          className="text-context-menu reminder-more-menu"
          role="menu"
          aria-label={copy.moreActions}
          style={{ left: moreMenu.x, top: moreMenu.y }}
          onContextMenu={(event) => event.preventDefault()}
          onMouseDown={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            className="text-context-menu-item"
            disabled={previewMode || !items.length}
            onClick={() => {
              setMoreMenu(null);
              setSnoozeFor({ scope: 'all', anchor: null });
            }}
          >
            <Timer size={15} />
            <span>{copy.snoozeAll}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="text-context-menu-item"
            disabled={previewMode || !items.length}
            onClick={() => { setMoreMenu(null); setConfirm('dismiss-all'); }}
          >
            <XCircle size={15} />
            <span>{copy.dismissAll}</span>
          </button>
        </div>
      )}

      {confirm && (
        <DialogPanel
          className="modal narrow"
          labelledBy="reminder-confirm-title"
          focusTarget="container"
          onBackdropMouseDown={() => setConfirm(null)}
        >
          <h2 id="reminder-confirm-title">
            {confirm === 'dismiss-all' ? copy.confirmDismissAllTitle : copy.confirmSnoozeAllTitle}
          </h2>
          <p>
            {(confirm === 'dismiss-all' ? copy.confirmDismissAllBody : copy.confirmSnoozeAllBody)
              .replace('{count}', String(items.length))}
          </p>
          <div className="row-actions">
            <button className="btn" onClick={() => setConfirm(null)}>{copy.cancel}<EscHint /></button>
            <button
              className={`btn ${confirm === 'dismiss-all' ? 'btn-danger' : 'btn-primary'}`}
              onClick={() => {
                if (confirm === 'dismiss-all') detach(api.dismissAll(), 'dismiss every reminder');
                if (confirm === 'snooze-all') {
                  for (const item of items) detach(api.snooze(item.id, minutes), 'snooze the reminder');
                }
                setConfirm(null);
              }}
            >
              {confirm === 'dismiss-all' ? copy.confirmDismissAllAction : copy.confirmSnoozeAllAction}
              <EnterGlyph />
            </button>
          </div>
        </DialogPanel>
      )}

      <TextContextMenu copy={copy} onOpenChange={setFieldMenuOpen} />
      {contextMenu && (
        <div
          ref={reminderMenuRef}
          className="text-context-menu reminder-context-menu"
          role="menu"
          aria-label={copy.reminderContextMenu}
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onContextMenu={(event) => event.preventDefault()}
          onMouseDown={(event) => event.stopPropagation()}
        >
          {contextMenu.ids.length === 1 && (
            <button type="button" role="menuitem" className="text-context-menu-item" disabled={previewMode} onClick={() => runContextAction('open')}>
              <ExternalLink size={15} />
              <span>{copy.openItem}</span>
            </button>
          )}
          {canCompleteContext(contextMenu.ids) && (
            <button type="button" role="menuitem" className="text-context-menu-item" disabled={previewMode} onClick={() => runContextAction('complete')}>
              <Check size={15} />
              <span>{contextMenu.ids.length === 1
                ? copy.markDone
                : copy.markDoneMany.replace('{n}', String(contextMenu.ids.length))}</span>
            </button>
          )}
          <button type="button" role="menuitem" className="text-context-menu-item" disabled={previewMode} onClick={() => runContextAction('dismiss')}>
            <X size={15} />
            <span>{contextMenu.ids.length === 1 ? copy.dismiss : copy.dismissMany.replace('{n}', String(contextMenu.ids.length))}</span>
          </button>
          <div className="text-context-menu-separator" />
          <button type="button" role="menuitem" className="text-context-menu-item" disabled={previewMode} onClick={() => runContextAction('delete')}>
            <Trash2 size={15} />
            <span>{contextMenu.ids.length === 1 ? copy.delete : copy.deleteMany.replace('{count}', String(contextMenu.ids.length))}</span>
          </button>
          <div className="text-context-menu-separator" />
          <button type="button" role="menuitem" className="text-context-menu-item" disabled={previewMode} onClick={() => runContextAction('dismiss-all')}>
            <XCircle size={15} />
            <span>{copy.dismissAll}</span>
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * The menu of the snooze, with the presets and a custom amount.
 *
 * It opens above the button that asked for it, and it never leaves the
 * window.
 */
function SnoozeMenu({
  copy,
  anchor,
  amount,
  unit,
  onAmount,
  onUnit,
  onPreset,
  onCustom,
  onClose,
}: {
  copy: Copy;
  anchor: HTMLElement | null;
  amount: number;
  unit: 'minutes' | 'hours' | 'days';
  onAmount: (value: number) => void;
  onUnit: (value: 'minutes' | 'hours' | 'days') => void;
  onPreset: (value: number | 'tomorrow') => void;
  onCustom: (minutes: number) => void;
  onClose: () => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; bottom: number } | null>(null);

  useEffect(() => {
    function place() {
      const box = boxRef.current;
      if (!box) return;
      const width = box.getBoundingClientRect().width;
      const rect = anchor?.getBoundingClientRect();
      const left = rect ? Math.min(Math.max(8, rect.left), window.innerWidth - width - 8) : 8;
      const bottom = rect ? Math.max(8, window.innerHeight - rect.top + 6) : 8;
      setPosition({ left, bottom });
    }
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [anchor]);

  useEffect(() => {
    function away(event: MouseEvent) {
      if (boxRef.current?.contains(event.target as Node)) return;
      onClose();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('mousedown', away);
    window.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', away);
      window.removeEventListener('keydown', escape);
    };
  }, [onClose]);

  // The amount is a free number, but it has to stay usable: an empty field
  // used to send NaN and the snooze was dropped without a word, and a huge
  // value overflowed the date. The ceiling matches the shared helper.
  const unitMinutes = unit === 'hours' ? 60 : unit === 'days' ? 1440 : 1;
  const maxAmount = Math.max(1, Math.floor(MAX_SNOOZE_MINUTES / unitMinutes));
  const safeAmount = Math.min(maxAmount, Math.max(1, Number.isFinite(amount) ? Math.floor(amount) : 1));
  const customMinutes = safeAmount * unitMinutes;

  return createPortal(
    <div
      className="snooze-menu"
      role="menu"
      aria-label={copy.snoozeFor}
      ref={boxRef}
      style={{ left: position?.left ?? -9999, bottom: position?.bottom ?? -9999 }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <button type="button" role="menuitem" className="snooze-menu-item" onClick={() => onPreset(10)}>
        {copy.min10}
      </button>
      <button type="button" role="menuitem" className="snooze-menu-item" onClick={() => onPreset(60)}>
        {copy.hour1}
      </button>
      <button type="button" role="menuitem" className="snooze-menu-item" onClick={() => onPreset('tomorrow')}>
        {copy.tomorrow9}
      </button>
      <div className="text-context-menu-separator" />
      <div className="snooze-menu-custom">
        <input
          type="number"
          min={1}
          max={maxAmount}
          value={amount}
          aria-label={copy.snoozeAmount}
          onChange={(e) => {
            const next = Number(e.target.value);
            // An empty field would otherwise become NaN and the apply button
            // would quietly do nothing.
            onAmount(Number.isFinite(next) ? Math.min(maxAmount, Math.max(1, Math.floor(next))) : 1);
          }}
        />
        <select value={unit} aria-label={copy.snoozeUnit} onChange={(e) => onUnit(e.target.value as 'minutes' | 'hours' | 'days')}>
          <option value="minutes">{copy.minutes}</option>
          <option value="hours">{copy.hours}</option>
          <option value="days">{copy.days}</option>
        </select>
        <Tooltip label={copy.snooze} placement="top">
          <button
            type="button"
            className="btn btn-primary snooze-menu-apply"
            aria-label={copy.applySnooze}
            onClick={() => onCustom(customMinutes)}
          >
            <SlidersHorizontal size={13} />
          </button>
        </Tooltip>
      </div>
    </div>,
    document.body,
  );
}
