/*
 * Display settings: theme, accent colour and motion.
 * Saved in localStorage and applied as data attributes on <html>.
 * index.html repeats the first apply inline so the page never flashes the wrong theme.
 */

import type { AccentId, MotionId, ResolvedTheme, SelectOption, Settings, ThemeId } from './types';

export const SETTINGS_KEY = 'everline.settings';

export const THEME_OPTIONS: SelectOption<ThemeId>[] = [
  { id: 'dark', name: 'Dark', note: 'Midnight sky and gold' },
  { id: 'light', name: 'Light', note: 'Warm paper and deep ink' },
  { id: 'system', name: 'Auto', note: 'Follow this device' },
];

export const ACCENT_OPTIONS: SelectOption<AccentId>[] = [
  { id: 'gold', name: 'Gold', colour: '#e8b56a' },
  { id: 'rose', name: 'Rose', colour: '#e58fa0' },
  { id: 'violet', name: 'Violet', colour: '#b79cff' },
  { id: 'sage', name: 'Sage', colour: '#a3d18f' },
];

export const MOTION_OPTIONS: SelectOption<MotionId>[] = [
  { id: 'system', name: 'Follow device' },
  { id: 'full', name: 'Full motion' },
  { id: 'reduced', name: 'Reduced' },
];

export const DEFAULT_SETTINGS: Settings = { theme: 'dark', accent: 'gold', motion: 'system' };

const THEMES = new Set<string>(THEME_OPTIONS.map((o) => o.id));
const ACCENTS = new Set<string>(ACCENT_OPTIONS.map((o) => o.id));
const MOTIONS = new Set<string>(MOTION_OPTIONS.map((o) => o.id));

const LIGHT_QUERY = '(prefers-color-scheme: light)';
const MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function media(query: string): MediaQueryList | null {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query) : null;
}

function pick<T extends string>(allowed: Set<string>, value: unknown, fallback: T): T {
  return typeof value === 'string' && allowed.has(value) ? (value as T) : fallback;
}

export function sanitizeSettings(raw: unknown): Settings {
  const value = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    theme: pick(THEMES, value.theme, DEFAULT_SETTINGS.theme),
    accent: pick(ACCENTS, value.accent, DEFAULT_SETTINGS.accent),
    motion: pick(MOTIONS, value.motion, DEFAULT_SETTINGS.motion),
  };
}

export function loadSettings(): Settings {
  try {
    return sanitizeSettings(JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || '{}'));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function resolveTheme(theme: ThemeId): ResolvedTheme {
  if (theme === 'light' || theme === 'dark') return theme;
  const mq = media(LIGHT_QUERY);
  return mq?.matches ? 'light' : 'dark';
}

export function prefersReducedMotion(): boolean {
  return Boolean(media(MOTION_QUERY)?.matches);
}

let appliedTheme: ResolvedTheme | null = null;

export function applySettings(nextSettings: unknown): Settings {
  const settings = sanitizeSettings(nextSettings);
  const root = document.documentElement;
  const theme = resolveTheme(settings.theme);
  const reduce = settings.motion === 'reduced' || (settings.motion === 'system' && prefersReducedMotion());
  root.dataset.theme = theme;
  root.dataset.themeSetting = settings.theme;
  root.dataset.accent = settings.accent;
  root.dataset.motion = reduce ? 'reduce' : 'full';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f3eee4' : '#05070f');
  const changed = appliedTheme !== null && appliedTheme !== theme;
  appliedTheme = theme;
  try {
    if (changed) window.dispatchEvent(new CustomEvent('archive:themechange', { detail: { theme, settings } }));
    window.dispatchEvent(new CustomEvent('archive:settingschange', { detail: { theme, settings } }));
  } catch {
    /* CustomEvent is available in all supported browsers */
  }
  return settings;
}

export function saveSettings(nextSettings: unknown): Settings {
  const settings = applySettings(nextSettings);
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* storage may be blocked; the choice still applies for this visit */
  }
  return settings;
}

export function initSettings(): Settings {
  let settings = loadSettings();
  settings = applySettings(settings);
  const light = media(LIGHT_QUERY);
  const motion = media(MOTION_QUERY);
  const onSystemChange = () => {
    settings = applySettings(loadSettings());
  };
  light?.addEventListener?.('change', onSystemChange);
  motion?.addEventListener?.('change', onSystemChange);
  return settings;
}
