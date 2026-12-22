import { createRoot } from 'react-dom/client';
import '@fontsource/cormorant-garamond/latin-400.css';
import '@fontsource/cormorant-garamond/latin-400-italic.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-600-italic.css';
import '@fontsource/manrope/latin-400.css';
import '@fontsource/manrope/latin-500.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-700.css';
import './styles/index.css';
import { hydrateArchive } from './lib/archive';
import type { ActiveTree, TreeMeta } from './lib/types';
import { initSettings } from './lib/settings';
import { ORIGINAL_ID, ORIGINAL_NAME, getActiveTree, getBuiltinData, takeFlash } from './lib/treeStore';

function markDesktopShell() {
  // The Electron window has no system title bar on macOS; CSS uses these
  // classes to reserve space for the traffic lights and to drag the window.
  const ua = navigator.userAgent || '';
  if (!/Electron/i.test(ua)) return;
  const root = document.documentElement;
  root.classList.add('is-electron');
  if (/Mac/i.test(navigator.platform || ua)) root.classList.add('is-electron-mac');
}

async function boot() {
  markDesktopShell();
  initSettings();
  let active: ActiveTree | null;
  try {
    active = await getActiveTree();
  } catch {
    active = null;
  }
  if (!active) {
    // getActiveTree has its own fallback; this is a last resort so the page still opens.
    active = {
      meta: { id: ORIGINAL_ID, name: ORIGINAL_NAME, builtin: true } as TreeMeta,
      data: getBuiltinData(),
    };
  }
  hydrateArchive(active.data);
  document.title = active.meta.builtin ? 'Everline' : `${active.meta.name} — Everline`;
  const flash = takeFlash();
  const { default: App } = await import('./App');
  createRoot(document.getElementById('root')!).render(
    <App
      activeTree={{ id: active.meta.id, name: active.meta.name, builtin: Boolean(active.meta.builtin) }}
      initialFlash={flash}
    />,
  );
}

boot();
