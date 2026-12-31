import { useRef, useState } from 'react';
import { Bell, Check, CheckCircle2, Keyboard, Lock, X } from 'lucide-react';
import type { Copy } from '../i18n';
import type { PublicSettings, ReminderPosition, ThemeId } from '@shared/types';
import { LANGUAGE_OPTIONS } from '@shared/languages';
import { applyTheme } from '../themes';
import { TINTS, tintRadioKeys, tintSwatchColor } from '../lib/tints';
import DialogPanel from './Dialog';
import { EnterGlyph, EscHint, useModalKeys } from './ModalKeys';
import Tooltip from './Tooltip';
import ThemePreview from './ThemePreview';
import { BrandIcon, BrandWordmark } from './BrandIcon';

const POSITION_CELLS: Array<{ id: ReminderPosition | null; dot: 'tl' | 'tc' | 'tr' | 'bl' | 'bc' | 'br' | 'center' | null }> = [
  { id: 'top-left', dot: 'tl' },
  { id: 'top-center', dot: 'tc' },
  { id: 'top-right', dot: 'tr' },
  { id: null, dot: null },
  { id: null, dot: 'center' },
  { id: null, dot: null },
  { id: 'bottom-left', dot: 'bl' },
  { id: 'bottom-center', dot: 'bc' },
  { id: 'bottom-right', dot: 'br' },
];

export default function OnboardingModal({
  copy,
  settings,
  onClose,
}: {
  copy: Copy;
  settings: PublicSettings;
  onClose: () => void;
}) {
  const api = window.cyberGoAPI;
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  const steps = [
    copy.onboarding.steps.welcome,
    copy.onboarding.steps.reminders,
    copy.onboarding.steps.ready,
  ];

  function patch(partial: Partial<PublicSettings>): Promise<void> {
    // Settings saves are serialized so rapid clicks cannot land out of order.
    const next = saveQueue.current.then(async () => {
      try {
        const saved = await api.patchSettings(partial);
        // The wizard renders before the app's own reload runs, so the click has
        // to repaint here: waiting for the broadcast leaves the old palette on
        // screen while the choice is already saved.
        if (partial.theme || partial.tint) applyTheme(saved.theme, saved.tint, saved.colorIntensity);
        setSaveError(false);
      } catch (error) {
        console.error('CyberGo could not save onboarding setting', error);
        setSaveError(true);
      }
    });
    saveQueue.current = next;
    return next;
  }

  async function finish() {
    if (busy) return;
    setBusy(true);
    setSaveError(false);
    try {
      if (!settings.onboardingDone) {
        await api.patchSettings({ onboardingDone: true });
      }
    } catch (error) {
      // Keep the wizard open so the user can retry instead of being left
      // stuck behind a pending flag that the app would show again.
      console.error('CyberGo could not mark onboarding done', error);
      setBusy(false);
      setSaveError(true);
      return;
    }
    setBusy(false);
    onClose();
  }

  useModalKeys(true, {
    esc: () => void finish(),
    enter: () => {
      if (step < 2) setStep((current) => (current < 2 ? ((current + 1) as 0 | 1 | 2) : current));
      else void finish();
    },
  });

  const themes: Array<{ id: ThemeId; label: string }> = [
    { id: 'cybergo', label: copy.themeCyber },
    { id: 'gray', label: copy.themeGray },
    { id: 'light', label: copy.themeLight },
  ];

  return (
    <DialogPanel
      className="modal onboarding-modal"
      labelledBy="onboarding-title"
      focusTarget="container"
      onBackdropMouseDown={() => void finish()}
    >
      <div className="onboarding-head">
        <div className="onboarding-brand">
          <BrandIcon className="onboarding-brand-icon" />
          <BrandWordmark />
        </div>

        <ol className="onboarding-steps">
          {steps.map((label, index) => (
            <li
              key={label}
              className={`onboarding-step-pill ${index === step ? 'is-active' : index < step ? 'is-done' : ''}`}
              aria-current={index === step ? 'step' : undefined}
            >
              <span className="onboarding-step-dot" />
              <span>{label}</span>
            </li>
          ))}
        </ol>

        <Tooltip label={copy.close} placement="left">
          <button type="button" className="modal-close" onClick={() => void finish()} aria-label={copy.close} disabled={busy}>
            <X size={16} />
          </button>
        </Tooltip>
      </div>

      <div className="onboarding-body">
        {step === 0 && (
          <div className="onboarding-pane">
            <div className="onboarding-hero">
              <BrandIcon className="onboarding-hero-icon" />
            </div>
            <h2 id="onboarding-title" className="onboarding-title">{copy.onboarding.step1Title}</h2>
            <p className="onboarding-sub">{copy.onboarding.step1Sub}</p>

            <div className="onboarding-group">
              <span className="onboarding-label">{copy.onboarding.step1Language}</span>
              <div className="onboarding-lang-grid" role="group" aria-label={copy.onboarding.step1Language}>
                {LANGUAGE_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    lang={option.value}
                    aria-pressed={settings.language === option.value}
                    className={`onboarding-choice ${settings.language === option.value ? 'is-active' : ''}`}
                    onClick={() => void patch({ language: option.value })}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="onboarding-appearance">
              <div className="onboarding-group">
                <span className="onboarding-label">{copy.theme}</span>
                <p className="hint">{copy.themeHint}</p>
                <div className="themes" role="group" aria-label={copy.theme}>
                  {themes.map((theme) => (
                    <button
                      key={theme.id}
                      type="button"
                      aria-pressed={settings.theme === theme.id}
                      className={`theme-card onboarding-theme-card ${settings.theme === theme.id ? 'on' : ''}`}
                      onClick={() => void patch({ theme: theme.id })}
                    >
                      <ThemePreview theme={theme.id} tint={settings.tint} intensity={settings.colorIntensity} />
                      <strong>{theme.label}</strong>
                    </button>
                  ))}
                </div>
              </div>

              <div className="onboarding-group">
                <span className="onboarding-label">{copy.tint}</span>
                <p className="hint">{copy.tintHint}</p>
                <div
                  className="tints onboarding-tints"
                  role="radiogroup"
                  aria-label={copy.tint}
                  onKeyDown={tintRadioKeys}
                >
                  {TINTS.map((tint) => (
                    <Tooltip key={tint.id} label={copy.tints[tint.id]}>
                      <button
                        type="button"
                        role="radio"
                        data-tint={tint.id}
                        aria-checked={settings.tint === tint.id}
                        aria-label={copy.tints[tint.id]}
                        className={`onboarding-tint ${settings.tint === tint.id ? 'on' : ''}`}
                        onClick={() => void patch({ tint: tint.id })}
                      >
                        <i
                          style={{
                            background: tintSwatchColor(tint.id, settings.theme, settings.colorIntensity),
                          }}
                          aria-hidden="true"
                        />
                        {settings.tint === tint.id && <Check size={14} className="tint-check" aria-hidden="true" />}
                      </button>
                    </Tooltip>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="onboarding-pane">
            <h2 id="onboarding-title" className="onboarding-title">{copy.onboarding.step2Title}</h2>
            <p className="onboarding-sub">{copy.onboarding.step2Sub}</p>

            <div className="onboarding-split">
              <div className="onboarding-group">
                <span className="onboarding-label">{copy.onboarding.step2Position}</span>
                <div className="position-monitor" role="group" aria-label={copy.onboarding.step2Position}>
                  {POSITION_CELLS.map((cell, index) => {
                    if (!cell.id) {
                      return (
                        <div key={`space-${index}`} className="position-cell is-spacer">
                          {cell.dot === 'center' && <span className="position-center-mark" />}
                        </div>
                      );
                    }
                    const active = settings.reminderPosition === cell.id;
                    return (
                      <Tooltip key={cell.id} label={copy.positions[cell.id]} placement="top">
                        <button
                          type="button"
                          className={`position-cell${active ? ' is-active' : ''}`}
                          aria-label={copy.positions[cell.id]}
                          aria-pressed={active}
                          onClick={() => void patch({ reminderPosition: cell.id! })}
                        >
                          <span className={`position-dot ${cell.dot}`} />
                        </button>
                      </Tooltip>
                    );
                  })}
                </div>
              </div>

              <div className="onboarding-checks">
                <label className="onboarding-check-card">
                  <input
                    type="checkbox"
                    checked={settings.soundEnabled}
                    onChange={(event) => void patch({ soundEnabled: event.target.checked })}
                  />
                  <span>{copy.onboarding.step2Sound}</span>
                </label>
                <div className="onboarding-hotkey-note">
                  <Keyboard size={15} />
                  <span>{copy.onboarding.step2HotkeyHint}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="onboarding-pane">
            <div className="onboarding-done-badge">
              <CheckCircle2 size={26} />
            </div>
            <h2 id="onboarding-title" className="onboarding-title">{copy.onboarding.step3Title}</h2>
            <p className="onboarding-sub">{copy.onboarding.step3Sub}</p>

            <div className="onboarding-tips">
              <div className="onboarding-tip-row">
                <Keyboard size={16} />
                <span>{copy.onboarding.step3TipQuick}</span>
              </div>
              <div className="onboarding-tip-row">
                <Lock size={16} />
                <span>{copy.onboarding.step3TipLock}</span>
              </div>
              <div className="onboarding-tip-row">
                <Bell size={16} />
                <span>{copy.onboarding.step3TipTray}</span>
              </div>
            </div>

            <p className="onboarding-foot-hint">{copy.onboarding.step3Hint}</p>
          </div>
        )}
      </div>

      {saveError && (
        <p className="onboarding-error" role="alert">
          {copy.onboarding.saveError}
        </p>
      )}

      <div className="onboarding-footer">
        <button type="button" className="btn onboarding-skip" onClick={() => void finish()} disabled={busy}>
          {copy.onboarding.skip}
          <EscHint />
        </button>

        <div className="onboarding-nav">
          {step > 0 && (
            <button
              type="button"
              className="btn"
              onClick={() => setStep((current) => (current > 0 ? ((current - 1) as 0 | 1 | 2) : current))}
              disabled={busy}
            >
              {copy.onboarding.back}
            </button>
          )}
          {step < 2 ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setStep((current) => (current < 2 ? ((current + 1) as 0 | 1 | 2) : current))}
              disabled={busy}
            >
              <span>{copy.onboarding.next}</span>
              <EnterGlyph />
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => void finish()} disabled={busy}>
              <Check size={14} />
              <span>{copy.onboarding.finish}</span>
              <EnterGlyph />
            </button>
          )}
        </div>
      </div>
    </DialogPanel>
  );
}
