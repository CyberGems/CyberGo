/**
 * Keyboard entry point for context menus.
 *
 * The app's menus are plain DOM and React handlers opened by `contextmenu`
 * events. Shift+F10 and the Menu key must open the menu of the focused element,
 * so these helpers synthesize the same event at the element's position instead
 * of duplicating each menu's open logic.
 */
export function isContextMenuKey(event: { key: string; shiftKey: boolean }): boolean {
  return event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10');
}

export function openContextMenuFromKey(
  event: { key: string; shiftKey: boolean; preventDefault(): void; stopPropagation(): void },
  anchor: HTMLElement | null,
): boolean {
  if (!anchor || !isContextMenuKey(event)) return false;
  event.preventDefault();
  event.stopPropagation();
  const rect = anchor.getBoundingClientRect();
  anchor.dispatchEvent(new MouseEvent('contextmenu', {
    bubbles: true,
    cancelable: true,
    view: window,
    button: 0,
    detail: 0,
    clientX: rect.left + Math.min(rect.width / 2, 16),
    clientY: rect.bottom - 1,
  }));
  return true;
}
