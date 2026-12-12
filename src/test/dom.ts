import { JSDOM } from 'jsdom';
import type { ReactElement } from 'react';

/**
 * A DOM for the hook tests.
 *
 * jsdom is installed on the globals before React DOM is imported, because
 * React reads `document` and `navigator` when its modules load. The imports
 * are dynamic for that reason, so a test only has to call `setupDom()` once at
 * the top and then use the returned `mount` and `act`.
 */
export async function setupDom() {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', {
    url: 'http://localhost/',
    pretendToBeVisual: true,
  });

  const globals: Record<string, unknown> = {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    HTMLInputElement: dom.window.HTMLInputElement,
    HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
    HTMLButtonElement: dom.window.HTMLButtonElement,
    Element: dom.window.Element,
    Node: dom.window.Node,
    Event: dom.window.Event,
    KeyboardEvent: dom.window.KeyboardEvent,
    FocusEvent: dom.window.FocusEvent,
    MouseEvent: dom.window.MouseEvent,
    CustomEvent: dom.window.CustomEvent,
    localStorage: dom.window.localStorage,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
  };
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  // Node ships its own read-only navigator, so it is replaced explicitly.
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true, writable: true });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

  // jsdom has no layout, so every element would report no client rects and
  // the focus trap would see no focusable child. A fake box fixes that.
  const rect = { x: 0, y: 0, top: 0, left: 0, right: 1, bottom: 1, width: 1, height: 1, toJSON: () => ({}) };
  dom.window.Element.prototype.getClientRects = function getClientRects() {
    return Object.assign([rect], { item: () => rect }) as unknown as DOMRectList;
  };
  // jsdom has no layout, so there is nothing to scroll either.
  dom.window.Element.prototype.scrollIntoView = () => {};

  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');

  async function mount(element: ReactElement) {
    const container = dom.window.document.createElement('div');
    dom.window.document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(element);
    });
    return {
      container,
      root,
      async unmount() {
        await act(async () => {
          root.unmount();
        });
        container.remove();
      },
    };
  }

  /** Lets the animation frames and timers scheduled by an effect run. */
  async function flushFrames(ms = 40) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, ms));
    });
  }

  return { dom, act, mount, flushFrames };
}
