/**
 * The tray blink that asks for attention while reminders are waiting.
 *
 * The alternation lives here, away from Electron, so it can be tested with a
 * stand-in tray that only records the frames it was handed. The caller owns
 * the two images and the real timer functions, which keeps this module free
 * of any import that a unit test could not satisfy.
 */

export interface AttentionFrame<T> {
  /** The calm icon, restored when nothing is waiting. */
  readonly normal: T;
  /** The highlighted icon, shown while a reminder is unanswered. */
  readonly alert: T;
}

export interface AttentionTray<T> {
  setImage(image: T): void;
}

export interface AttentionTimers {
  setInterval: (callback: () => void, ms: number) => unknown;
  clearInterval: (handle: unknown) => void;
}

export interface TrayAttention {
  /** Starts the blink when something is pending, otherwise stops it. */
  update(hasPending: boolean): void;
  /** Stops the blink and puts the calm frame back. Safe to call twice. */
  stop(): void;
}

/** One second each way: visible, but far from a strobe. */
export const TRAY_BLINK_INTERVAL_MS = 1_000;

export function createTrayAttention<T>(
  frame: AttentionFrame<T>,
  tray: AttentionTray<T>,
  timers: AttentionTimers,
): TrayAttention {
  let timer: unknown = null;
  // Which frame the tray is showing, so stop() can return to the calm one even
  // when the blink was caught mid-cycle.
  let alertShowing = false;

  function show(isAlert: boolean): void {
    alertShowing = isAlert;
    tray.setImage(isAlert ? frame.alert : frame.normal);
  }

  function stop(): void {
    if (timer !== null) {
      timers.clearInterval(timer);
      timer = null;
    }
    if (alertShowing) show(false);
  }

  function start(): void {
    if (timer !== null) return;
    show(true);
    timer = timers.setInterval(() => show(!alertShowing), TRAY_BLINK_INTERVAL_MS);
  }

  return {
    update(hasPending: boolean): void {
      if (hasPending) start();
      else stop();
    },
    stop,
  };
}
