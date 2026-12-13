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
