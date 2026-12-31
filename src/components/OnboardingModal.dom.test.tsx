import assert from 'node:assert/strict';
import test from 'node:test';
import type { PublicSettings } from '@shared/types';
import { setupDom } from '../test/dom';

const { mount, act, flushFrames, dom } = await setupDom();
const { copyOf } = await import('../i18n');
const { useState } = await import('react');
const { default: OnboardingModal } = await import('./OnboardingModal');

const copy = copyOf('en');

const baseSettings: PublicSettings = {
  theme: 'cybergo',
  tint: 'coral',
  colorIntensity: 100,
  language: 'en',
  soundEnabled: false,
  soundPath: '',
  lockLevel: 'hard',
  lockOnLaunch: false,
  autobackup: false,
  autobackupKeep: 3,
  openAtLogin: true,
  startMinimized: true,
  reminderAlwaysOnTop: true,
  reminderDisplayId: 0,
  reminderDisplayBounds: null,
  reminderPosition: 'bottom-right',
  passwordHint: '',
  authMethod: 'password',
  accessLogEnabled: false,
  onboardingDone: false,
  showSuiteRecommendations: true,
};

function installApi(
  patchSettings: (patch: Partial<PublicSettings>) => Promise<PublicSettings>,
) {
  const patches: Partial<PublicSettings>[] = [];
  const api = {
    patchSettings: async (patch: Partial<PublicSettings>) => {
      patches.push(patch);
      return patchSettings(patch);
    },
  };
  (dom.window as unknown as { cyberGoAPI: unknown }).cyberGoAPI = api;
  return { patches };
}

function press(key: string) {
  return act(async () => {
    document.body.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
}

function click(target: HTMLElement) {
  return act(async () => {
    target.click();
  });
}

async function renderModal(overrides: Partial<PublicSettings> = {}) {
  const state = { closed: 0 };
  function Harness() {
    const [open, setOpen] = useState(true);
    if (!open) return <div data-onboarding-closed="true" />;
    return (
      <OnboardingModal
        copy={copy}
        settings={{ ...baseSettings, ...overrides }}
        onClose={() => { state.closed += 1; setOpen(false); }}
      />
    );
  }
  const view = await mount(<Harness />);
  await flushFrames();
  return { view, closed: () => state.closed };
}

test('the wizard exposes accessible controls and keeps startup out of step 2', async () => {
  installApi(async (patch) => ({ ...baseSettings, ...patch }));
  const { view, closed } = await renderModal();
  try {
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    assert.notEqual(dialog, null);
    assert.equal(dialog.contains(document.activeElement), true);

    const steps = Array.from(dialog.querySelectorAll<HTMLElement>('.onboarding-steps li'));
    assert.deepEqual(steps.map((step) => step.textContent), [
      copy.onboarding.steps.welcome,
      copy.onboarding.steps.reminders,
      copy.onboarding.steps.ready,
    ]);
    assert.equal(steps[0].getAttribute('aria-current'), 'step');
    assert.equal(dialog.querySelector('.onboarding-steps[aria-hidden="true"]'), null);

    const english = Array.from(dialog.querySelectorAll<HTMLButtonElement>('.onboarding-choice'))
      .find((button) => button.textContent === 'English')!;
    assert.equal(english.getAttribute('aria-pressed'), 'true');
    const theme = Array.from(dialog.querySelectorAll<HTMLButtonElement>('.onboarding-theme-card'))
      .find((button) => button.textContent?.includes(copy.themeCyber))!;
    assert.equal(theme.getAttribute('aria-pressed'), 'true');

    await press('Enter');
    await flushFrames();
    assert.equal(document.querySelector('.onboarding-title')?.textContent, copy.onboarding.step2Title);
    assert.equal(dialog.textContent?.includes(copy.startWithWindows), false);
    assert.equal(dialog.textContent?.includes(copy.startMinimized), false);
    assert.equal(dialog.querySelectorAll('input[type="checkbox"]').length, 1);
    assert.equal(dialog.querySelectorAll('.onboarding-steps li')[1].getAttribute('aria-current'), 'step');

    await press('Enter');
    await flushFrames();
    assert.equal(document.querySelector('.onboarding-title')?.textContent, copy.onboarding.step3Title);
    assert.equal(dialog.querySelectorAll('.onboarding-steps li')[2].getAttribute('aria-current'), 'step');

    await press('Enter');
    await flushFrames();
    assert.equal(closed(), 1);
    assert.equal(document.querySelector('[role="dialog"]'), null);
  } finally {
    await view.unmount();
  }
});

test('a failed completion keeps the wizard open and retries until it saves', async () => {
  let fail = true;
  const { patches } = installApi(async (patch) => {
    if (fail) throw new Error('disk full');
    return { ...baseSettings, ...patch };
  });
  const { view, closed } = await renderModal();
  try {
    await press('Enter');
    await flushFrames();
    await press('Enter');
    await flushFrames();
    await press('Enter');
    await flushFrames();

    assert.equal(closed(), 0);
    assert.notEqual(document.querySelector('[role="dialog"]'), null);
    assert.equal(document.querySelector('[role="alert"]')?.textContent, copy.onboarding.saveError);
    assert.deepEqual(patches, [{ onboardingDone: true }]);

    fail = false;
    await press('Enter');
    await flushFrames();
    assert.equal(closed(), 1);
    assert.equal(document.querySelector('[role="dialog"]'), null);
    assert.deepEqual(patches, [{ onboardingDone: true }, { onboardingDone: true }]);
  } finally {
    await view.unmount();
  }
});

test('Escape completes a first run and closes a replay without saving again', async () => {
  const { patches } = installApi(async (patch) => ({ ...baseSettings, ...patch }));
  const first = await renderModal();
  await press('Escape');
  await flushFrames();
  assert.equal(first.closed(), 1);
  assert.deepEqual(patches, [{ onboardingDone: true }]);
  await first.view.unmount();

  const replay = await renderModal({ onboardingDone: true });
  await press('Escape');
  await flushFrames();
  assert.equal(replay.closed(), 1);
  assert.deepEqual(patches, [{ onboardingDone: true }]);
  assert.equal(document.querySelector('[role="dialog"]'), null);
  await replay.view.unmount();
});

test('an option that fails to save shows the alert until a save succeeds', async () => {
  let fail = true;
  installApi(async (patch) => {
    if (fail) throw new Error('disk full');
    return { ...baseSettings, ...patch };
  });
  const { view, closed } = await renderModal();
  try {
    const languageButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.onboarding-choice'));
    fail = true;
    await click(languageButtons[1]);
    await flushFrames();
    assert.equal(document.querySelector('[role="alert"]')?.textContent, copy.onboarding.saveError);

    fail = false;
    await click(languageButtons[0]);
    await flushFrames();
    assert.equal(document.querySelector('[role="alert"]'), null);
    assert.equal(closed(), 0);
  } finally {
    await view.unmount();
  }
});
