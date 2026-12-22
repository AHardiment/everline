/*
 * Display settings: theme, accent colour and motion.
 * Saved in localStorage and applied as data attributes on <html>.
 * index.html repeats the first apply inline so the page never flashes the wrong theme.
 */

export const SETTINGS_KEY = 'everline.settings';

export const THEME_OPTIONS = [
  { id: 'dark', name: 'Dark', note: 'Midnight sky and gold' },
  { id: 'light', name: 'Light', note: 'Warm paper and deep ink' },
  { id: 'system', name: 'Auto', note: 'Follow this device' },
];

export const ACCENT_OPTIONS = [
  { id: 'gold', name: 'Gold', colour: '#e8b56a' },
  { id: 'rose', name: 'Rose', colour: '#e58fa0' },
  { id: 'violet', name: 'Violet', colour: '#b79cff' },
  { id: 'sage', name: 'Sage', colour: '#a3d18f' },
];

export const MOTION_OPTIONS = [
  { id: 'system', name: 'Follow device' },
  { id: 'full', name: 'Full motion' },
  { id: 'reduced', name: 'Reduced' },
];

export const DEFAULT_SETTINGS = { theme: 'dark', accent: 'gold', motion: 'system' };

const THEMES = new Set(THEME_OPTIONS.map((o) => o.id));
const ACCENTS = new Set(ACCENT_OPTIONS.map((o) => o.id));
const MOTIONS = new Set(MOTION_OPTIONS.map((o) => o.id));

const LIGHT_QUERY = '(prefers-color-scheme: light)';
const MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function media(query) {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query) : null;
}

export function sanitizeSettings(raw) {
  const value = raw && typeof raw === 'object' ? raw : {};
  return {
    theme: THEMES.has(value.theme) ? value.theme : DEFAULT_SETTINGS.theme,
    accent: ACCENTS.has(value.accent) ? value.accent : DEFAULT_SETTINGS.accent,
    motion: MOTIONS.has(value.motion) ? value.motion : DEFAULT_SETTINGS.motion,
  };
}

export function loadSettings() {
  try {
    return sanitizeSettings(JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || '{}'));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function resolveTheme(theme) {
  if (theme === 'light' || theme === 'dark') return theme;
  const mq = media(LIGHT_QUERY);
  return mq?.matches ? 'light' : 'dark';
}

export function prefersReducedMotion() {
  return Boolean(media(MOTION_QUERY)?.matches);
}

let appliedTheme = null;

export function applySettings(nextSettings) {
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

export function saveSettings(nextSettings) {
  const settings = applySettings(nextSettings);
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* storage may be blocked; the choice still applies for this visit */
  }
  return settings;
}

export function initSettings() {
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
