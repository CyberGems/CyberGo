// Hover text of the tray icon. The suite standard is the app name plus a single
// segment, capped at 63 characters because that is what Windows displays, with
// the ellipsis included in the cap.
export const TRAY_TOOLTIP_MAX_LENGTH = 63;

/**
 * The hover text of the tray icon.
 *
 * The second segment is either the shortcut that opens the window or the line
 * that says something is waiting. The attention line wins: while the icon is
 * blinking, what the user needs to know is why, not which key opens the app.
 */
export function formatTrayTooltip(shortcut?: string | null, attention?: string | null): string {
  const cleanAttention = String(attention || '').trim();
  const cleanShortcut = String(shortcut || '').trim();
  const segment = cleanAttention || cleanShortcut;
  const text = segment ? `CyberGo · ${segment}` : 'CyberGo';
  return text.length > TRAY_TOOLTIP_MAX_LENGTH
    ? `${text.slice(0, TRAY_TOOLTIP_MAX_LENGTH - 1)}…`
    : text;
}
