/** The Run value Electron writes for this app (its AppUserModelId). */
export const LOGIN_ITEM_NAME = 'com.cybergo.app';

/**
 * Whether the app was launched by the login item and must stay in the tray.
 *
 * The login item is registered with `--hidden` (see `loginItemArgs`), so a
 * launch at login keeps the window hidden, while a manual launch shows it.
 */
export function startsHidden(argv: readonly string[]): boolean {
  return argv.includes('--hidden');
}

/**
 * The arguments the login item is registered with.
 *
 * In development Electron also needs the app path, and the `--hidden` flag
 * goes after it when the user asked the app to start in the tray.
 */
export function loginItemArgs(appPath: string, packaged: boolean, startMinimized: boolean): string[] {
  return [...(packaged ? [] : [appPath]), ...(startMinimized ? ['--hidden'] : [])];
}

export interface LoginLaunchItem {
  name: string;
  enabled?: boolean;
}

/**
 * Reads our login registration from the OS list Electron returns. Registration
 * is only active when the entry is enabled in StartupApproved, so a launch
 * disabled from Task Manager or Windows Settings counts as off.
 */
export function loginItemEnabledFromOs(launchItems: readonly LoginLaunchItem[] | undefined): boolean {
  return Boolean(launchItems?.some((item) => item.name === LOGIN_ITEM_NAME && item.enabled === true));
}

export interface LoginReconciliation {
  openAtLogin: boolean;
  changed: boolean;
}

/** The saved openAtLogin boolean synced to the OS registration. */
export function reconcileOpenAtLogin(
  saved: boolean,
  launchItems: readonly LoginLaunchItem[] | undefined,
): LoginReconciliation {
  const openAtLogin = loginItemEnabledFromOs(launchItems);
  return { openAtLogin, changed: openAtLogin !== saved };
}
