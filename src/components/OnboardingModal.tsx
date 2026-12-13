import { useState } from 'react';
import { Bell, Check, CheckCircle2, Keyboard, Lock, X } from 'lucide-react';
import type { Copy } from '../i18n';
import type { PublicSettings, ReminderPosition, ThemeId } from '@shared/types';
import { LANGUAGE_OPTIONS } from '@shared/languages';
import { applyTheme } from '../themes';
import { TINTS, tintRadioKeys } from '../lib/tints';
import DialogPanel from './Dialog';
import { EnterGlyph, EscHint, useModalKeys } from './ModalKeys';
import Tooltip from './Tooltip';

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

  const steps = [
    copy.onboarding.steps.welcome,
    copy.onboarding.steps.reminders,
    copy.onboarding.steps.ready,
  ];

  async function patch(partial: Partial<PublicSettings>) {
    try {
      const saved = await api.patchSettings(partial);
      // The wizard renders before the app's own reload runs, so the click has
      // to repaint here: waiting for the broadcast leaves the old palette on
      // screen while the choice is already saved.
      if (partial.theme || partial.tint) applyTheme(saved.theme, saved.tint);
    } catch (error) {
      console.error('CyberGo could not save onboarding setting', error);
    }
  }

  async function finish() {
    if (busy) return;
    setBusy(true);
    try {
      if (!settings.onboardingDone) {
        await api.patchSettings({ onboardingDone: true });
      }
    } catch (error) {
      console.error('CyberGo could not mark onboarding done', error);
    } finally {
      setBusy(false);
      onClose();
    }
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
          <img src="icon.png" alt="" className="onboarding-brand-icon" draggable={false} />
          <span>CyberGo</span>
        </div>

        <div className="onboarding-steps" aria-hidden="true">
          {steps.map((label, index) => (
            <div
              key={label}
              className={`onboarding-step-pill ${index === step ? 'is-active' : index < step ? 'is-done' : ''}`}
            >
              <span className="onboarding-step-dot" />
              <span>{label}</span>
            </div>
          ))}
        </div>

        <Tooltip label={copy.close} placement="left">
          <button type="button" className="modal-close" onClick={() => void finish()} aria-label={copy.close}>
            <X size={16} />
          </button>
        </Tooltip>
      </div>

      <div className="onboarding-body">
        {step === 0 && (
          <div className="onboarding-pane">
            <div className="onboarding-hero">
              <img src="icon.png" alt="" draggable={false} />
            </div>
            <h2 id="onboarding-title" className="onboarding-title">{copy.onboarding.step1Title}</h2>
            <p className="onboarding-sub">{copy.onboarding.step1Sub}</p>

            <div className="onboarding-group">
              <span className="onboarding-label">{copy.onboarding.step1Language}</span>
              <div className="onboarding-lang-grid">
                {LANGUAGE_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    lang={option.value}
                    className={`onboarding-choice ${settings.language === option.value ? 'is-active' : ''}`}
                    onClick={() => void patch({ language: option.value })}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="onboarding-group">
              <span className="onboarding-label">{copy.tint}</span>
              <div
                className="tints onboarding-tints"
                role="radiogroup"
                aria-label={copy.tint}
                onKeyDown={tintRadioKeys}
              >
                {TINTS.map((tint) => (
                  <button
                    key={tint.id}
                    type="button"
                    role="radio"
                    data-tint={tint.id}
                    aria-checked={settings.tint === tint.id}
                    aria-label={copy.tints[tint.id]}
                    title={copy.tints[tint.id]}
                    disabled={settings.theme === 'gray'}
                    className={`onboarding-tint ${settings.tint === tint.id ? 'on' : ''}`}
                    onClick={() => void patch({ tint: tint.id })}
                  >
                    <i
                      style={{
                        background: settings.theme === 'light' ? tint.light.base : tint.cybergo.base,
                      }}
                      aria-hidden="true"
                    />
                    <span>{copy.tints[tint.id]}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="onboarding-group">
              <span className="onboarding-label">{copy.onboarding.step1Theme}</span>
              <div className="themes">
                {themes.map((theme) => (
                  <button
                    key={theme.id}
                    type="button"
                    className={`theme-card onboarding-theme-card ${settings.theme === theme.id ? 'on' : ''}`}
                    onClick={() => void patch({ theme: theme.id })}
                  >
                    <span className={`onboarding-swatch is-${theme.id}`} aria-hidden="true">
                      <i />
                      <i />
                    </span>
                    <strong>{theme.label}</strong>
                  </button>
                ))}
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
                <label className="onboarding-check-card">
                  <input
                    type="checkbox"
                    checked={settings.openAtLogin}
                    onChange={(event) => void patch({ openAtLogin: event.target.checked })}
                  />
                  <span>{copy.onboarding.step2Startup}</span>
                </label>
                <label className="onboarding-check-card">
                  <input
                    type="checkbox"
                    checked={settings.startMinimized}
                    onChange={(event) => void patch({ startMinimized: event.target.checked })}
                  />
                  <span>{copy.startMinimized}</span>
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

      <div className="onboarding-footer">
        <button type="button" className="btn onboarding-skip" onClick={() => void finish()}>
          {copy.onboarding.skip}
          <EscHint />
        </button>

        <div className="onboarding-nav">
          {step > 0 && (
            <button
              type="button"
              className="btn"
              onClick={() => setStep((current) => (current > 0 ? ((current - 1) as 0 | 1 | 2) : current))}
            >
              {copy.onboarding.back}
            </button>
          )}
          {step < 2 ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setStep((current) => (current < 2 ? ((current + 1) as 0 | 1 | 2) : current))}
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
