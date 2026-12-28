import assert from 'node:assert/strict';
import test from 'node:test';
import type { UpdateCheck } from '@shared/types';
import { setupDom } from '../test/dom';

const { mount, act, dom } = await setupDom();
const { useUpdateNotice } = await import('./useUpdateNotice');

function release(overrides: Partial<UpdateCheck> = {}): UpdateCheck {
  return {
    available: true,
    latest: 'v1.2.3',
    url: null,
    error: null,
    downloaded: false,
    canInstall: true,
    ...overrides,
  };
}

function createApi(results: UpdateCheck[]) {
  let status: ((result: UpdateCheck) => void) | null = null;
  let progress: ((tag: string, percent: number) => void) | null = null;
  const calls: string[] = [];
  const api = {
    onUpdatesStatus: (callback: (result: UpdateCheck) => void) => { status = callback; return () => {}; },
    onUpdateProgress: (callback: (tag: string, percent: number) => void) => { progress = callback; return () => {}; },
    checkUpdates: async () => {
      calls.push('check');
      return results.shift() ?? release({ available: false, latest: null });
    },
    downloadUpdate: async () => 'ready',
    cancelUpdateDownload: async () => true,
    installUpdate: async () => ({ ok: true, downloaded: true }),
    openExternal: async () => true,
  };
  (dom.window as unknown as { cyberGoAPI: unknown }).cyberGoAPI = api;
  return { calls, status: (value: UpdateCheck) => status?.(value), progress: (tag: string, percent: number) => progress?.(tag, percent) };
}

function Probe({ notifications = true, unlocked = true }: { notifications?: boolean; unlocked?: boolean }) {
  const update = useUpdateNotice(notifications, unlocked);
  return (
    <div>
      <output data-offer>{update.offer ? `${update.offer.release.latest}:${update.offer.phase}` : 'none'}</output>
      <output data-open>{String(update.open)}</output>
      <button data-check onClick={() => void update.checkManually()}>check</button>
      <button data-skip onClick={() => update.skip()}>skip</button>
      <button data-show onClick={() => update.show()}>show</button>
    </div>
  );
}

const text = (selector: string) => document.querySelector(selector)?.textContent ?? '';

test('an available update opens the notice and can be skipped for that version', async () => {
  createApi([release()]);
  const view = await mount(<Probe />);
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  assert.equal(text('[data-offer]'), 'v1.2.3:available');
  assert.equal(text('[data-open]'), 'true');
  await act(async () => {
    document.querySelector<HTMLButtonElement>('[data-skip]')?.click();
  });
  assert.equal(text('[data-offer]'), 'none');
  assert.equal(dom.window.localStorage.getItem('cybergo-skipped-update'), '1.2.3');
  await view.unmount();
});

test('a skipped version stays hidden on the next automatic check but a manual one shows it', async () => {
  createApi([release(), release(), release()]);
  dom.window.localStorage.setItem('cybergo-skipped-update', '1.2.3');
  const view = await mount(<Probe />);
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  assert.equal(text('[data-offer]'), 'none');
  await act(async () => {
    document.querySelector<HTMLButtonElement>('[data-check]')?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  assert.equal(text('[data-offer]'), 'v1.2.3:available');
  assert.equal(text('[data-open]'), 'true');
  await view.unmount();
});

test('nothing is checked while notifications are off, and a manual check still works', async () => {
  createApi([release()]);
  const view = await mount(<Probe notifications={false} />);
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  assert.equal(text('[data-offer]'), 'none');
  await act(async () => {
    document.querySelector<HTMLButtonElement>('[data-check]')?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  assert.equal(text('[data-offer]'), 'v1.2.3:available');
  assert.equal(text('[data-open]'), 'true');
  await view.unmount();
});
