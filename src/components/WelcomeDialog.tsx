import { useEffect, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import Icon from './Icons';
import { APP_STAGE, APP_VERSION } from '../lib/version';
import { meta, num } from '../lib/archive';

const WELCOME_KEY = 'everline.welcomed';

export function shouldShowWelcome() {
  try {
    return !window.localStorage.getItem(WELCOME_KEY);
  } catch {
    return false;
  }
}

export function markWelcomeSeen() {
  try {
    window.localStorage.setItem(WELCOME_KEY, '1');
  } catch {
    /* Storage may be blocked; the dialog simply shows again next time. */
  }
}

const STEPS = [
  {
    number: '01',
    title: 'Look around',
    body: `The built-in demo archive is read-only: ${num(meta.totalPeople)} fictional lives seen as a constellation, an atlas, a timeline, a people index and ${meta.stories} stories.`,
  },
  {
    number: '02',
    title: 'Bring your own tree',
    body: 'Upload a CSV or GEDCOM file. Rich GEDCOM details such as occupations, residences, notes, sources and marriages are kept in each profile.',
  },
  {
    number: '03',
    title: 'Make it yours',
    body: 'Correct any record in your own tree with Edit record. Change the theme, accent colour and motion in Appearance. Everything stays on this device.',
  },
];

export interface WelcomeDialogProps {
  onClose: () => void;
  onUpload: () => void;
}

export default function WelcomeDialog({ onClose, onUpload }: WelcomeDialogProps) {
  const dialogRef = useRef<HTMLElement | null>(null);
  const startRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const focusTimer = window.setTimeout(() => startRef.current?.focus(), 60);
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
  }, [onClose]);

  const trapFocus = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Tab') return;
    const root = dialogRef.current;
    if (!root) return;
    const items = [...root.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]')].filter((el) => el.offsetParent !== null);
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

  return (
    <div
      className="tree-overlay welcome-overlay"
      onMouseDown={(e: MouseEvent<HTMLDivElement>) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="welcome-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-title"
        aria-describedby="welcome-lede"
        ref={dialogRef}
        onKeyDown={trapFocus}
      >
        <header className="welcome-dialog__head">
          <img className="welcome-dialog__logo" src="./logo.svg" alt="" width="72" height="72" />
          <p className="eyebrow">
            Welcome{APP_STAGE ? ` · ${APP_STAGE}` : ''} · v{APP_VERSION}
          </p>
          <h2 id="welcome-title">
            Everline <em>is open.</em>
          </h2>
          <p id="welcome-lede" className="welcome-dialog__lede">
            A living record of people, places and unfinished connections. Begin with the original archive, or open a tree of your own.
          </p>
        </header>

        <div className="welcome-dialog__body">
          <ol className="welcome-steps">
            {STEPS.map((step) => (
              <li key={step.number} className="welcome-step">
                <span className="welcome-step__number">{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </li>
            ))}
          </ol>

          <div className="welcome-dialog__actions">
            <button ref={startRef} type="button" className="cta cta--primary" onClick={onClose}>
              <span>Start exploring</span>
              <Icon name="arrowRight" size={17} />
            </button>
            <button type="button" className="cta cta--ghost" onClick={onUpload}>
              <Icon name="upload" size={16} />
              <span>Upload a CSV or GEDCOM</span>
            </button>
          </div>
          <p className="welcome-dialog__note">
            Press <kbd>/</kbd> to search from any view. Reopen <strong>Family trees</strong> or <strong>Appearance</strong> from the top bar at any time. Nothing leaves this
            device.
          </p>
        </div>
      </section>
    </div>
  );
}
