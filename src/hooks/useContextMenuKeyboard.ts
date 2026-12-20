import { useEffect, useRef, type RefObject } from 'react';

/**
 * Keyboard behavior for the item and reminder context menus.
 *
 * The menu takes focus on its first enabled item, arrows and Home/End move
 * through the items, and Escape or Tab closes it and restores the element that
 * opened it. The caller keeps the mouse behavior and the open/close state.
 */
export function useContextMenuKeyboard({
  isOpen,
  menuRef,
  onClose,
}: {
  isOpen: boolean;
  menuRef: RefObject<HTMLElement | null>;
  onClose: () => void;
}): void {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const menu = menuRef.current;
    if (!menu) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;

    const items = (): HTMLElement[] =>
      Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]'))
        .filter((item) => !item.hasAttribute('disabled') && item.getAttribute('aria-disabled') !== 'true');

    items()[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      const list = items();
      if (!list.length) return;
      const index = list.indexOf(document.activeElement as HTMLElement);
      switch (event.key) {
        case 'ArrowDown':
          event.preventDefault();
          list[(index + 1) % list.length]?.focus();
          break;
        case 'ArrowUp':
          event.preventDefault();
          list[(index - 1 + list.length) % list.length]?.focus();
          break;
        case 'Home':
          event.preventDefault();
          list[0]?.focus();
          break;
        case 'End':
          event.preventDefault();
          list[list.length - 1]?.focus();
          break;
        case 'Escape':
        case 'Tab':
          event.preventDefault();
          event.stopPropagation();
          onCloseRef.current();
          break;
      }
    };

    menu.addEventListener('keydown', onKeyDown);
    return () => {
      menu.removeEventListener('keydown', onKeyDown);
      // An action can open a dialog with its own autofocus. Restore the opener
      // only when focus is still on the menu (Escape, Tab, or an outside click
      // that did not move focus to another control).
      const active = document.activeElement;
      const focusStayedOnMenu = !active || active === document.body || menu.contains(active);
      if (previouslyFocused && document.contains(previouslyFocused) && focusStayedOnMenu) {
        previouslyFocused.focus();
      }
    };
  }, [isOpen, menuRef]);
}
