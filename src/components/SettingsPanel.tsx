import { useEffect, useRef, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react';
import Icon from './Icons';
import { ACCENT_OPTIONS, MOTION_OPTIONS, THEME_OPTIONS } from '../lib/settings';
import { APP_STAGE, APP_VERSION } from '../lib/version';
import type { AccentId, MotionId, Settings, ThemeId } from '../lib/types';

export interface SettingsPanelProps {
  open: boolean;
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onClose: () => void;
}

export default function SettingsPanel({ open, settings, onChange, onClose }: SettingsPanelProps) {
  const dialogRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 40);
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const trapFocus = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Tab') return;
    const root = dialogRef.current;
    if (!root) return;
    const items = [...root.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), a[href]')].filter(
      (el) => el.offsetParent !== null,
    );
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  if (!open) return null;

  return (
    <div
      className="tree-overlay settings-overlay"
      onMouseDown={(e: MouseEvent<HTMLDivElement>) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="settings-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-dialog-title"
        ref={dialogRef}
        onKeyDown={trapFocus}
      >
        <header className="settings-dialog__head">
          <div>
            <p className="eyebrow">Display</p>
            <h2 id="settings-dialog-title">Appearance</h2>
            <p className="settings-dialog__lede">
              Choose how the archive looks on this device. Your choice is saved in this browser only.
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="icon-button"
            aria-label="Close appearance settings"
            onClick={onClose}
          >
            <Icon name="close" size={18} />
          </button>
        </header>

        <div className="settings-dialog__body">
          <section className="settings-group" aria-labelledby="settings-theme-title">
            <div className="settings-group__head">
              <h3 id="settings-theme-title">Theme</h3>
              <span>Dark, light, or match this device</span>
            </div>
            <div className="theme-options" role="radiogroup" aria-labelledby="settings-theme-title">
              {THEME_OPTIONS.map((opt) => {
                const active = settings.theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`theme-option ${active ? 'is-active' : ''}`}
                    onClick={() => onChange({ theme: opt.id as ThemeId })}
                  >
                    <span className={`theme-preview theme-preview--${opt.id}`} aria-hidden="true">
                      <span className="theme-preview__sky" />
                      <span className="theme-preview__line theme-preview__line--a" />
                      <span className="theme-preview__line theme-preview__line--b" />
                      <span className="theme-preview__dot" />
                    </span>
                    <span className="theme-option__text">
                      <strong>{opt.name}</strong>
                      <small>{opt.note}</small>
                    </span>
                    <span className="settings-check" aria-hidden="true">
                      {active ? <Icon name="check" size={13} stroke={2.2} /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="settings-group" aria-labelledby="settings-accent-title">
            <div className="settings-group__head">
              <h3 id="settings-accent-title">Accent colour</h3>
              <span>Used for highlights, links and buttons</span>
            </div>
            <div className="accent-options" role="radiogroup" aria-labelledby="settings-accent-title">
              {ACCENT_OPTIONS.map((opt) => {
                const active = settings.accent === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`accent-option ${active ? 'is-active' : ''}`}
                    onClick={() => onChange({ accent: opt.id as AccentId })}
                    aria-label={`${opt.name} accent`}
                  >
                    <span className="accent-option__dot" style={{ '--swatch': opt.colour } as CSSProperties} aria-hidden="true" />
                    <span className="accent-option__name">{opt.name}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="settings-group" aria-labelledby="settings-motion-title">
            <div className="settings-group__head">
              <h3 id="settings-motion-title">Motion</h3>
              <span>Reduce drifting stars, fades and transitions</span>
            </div>
            <div className="motion-options" role="radiogroup" aria-labelledby="settings-motion-title">
              {MOTION_OPTIONS.map((opt) => {
                const active = settings.motion === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`motion-option ${active ? 'is-active' : ''}`}
                    onClick={() => onChange({ motion: opt.id as MotionId })}
                  >
                    {opt.name}
                  </button>
                );
              })}
            </div>
          </section>

          <footer className="settings-about" aria-label="About this app">
            <div className="settings-about__brand">
              <img src="./logo.svg" alt="" width="34" height="34" />
              <div>
                <strong>Everline</strong>
                <span>
                  Version {APP_VERSION}
                  {APP_STAGE ? <em className="settings-about__stage">{APP_STAGE}</em> : null}
                </span>
              </div>
            </div>
            <p>
              {APP_STAGE
                ? 'This is a beta build. Features may change, and you may find bugs. Your trees stay on this device.'
                : 'Your trees stay on this device.'}
            </p>
          </footer>
        </div>
      </section>
    </div>
  );
}
