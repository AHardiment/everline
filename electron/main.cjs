const { app, BrowserWindow, Menu, protocol, session, shell } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

/*
 * Desktop shell for Everline.
 *
 * The renderer is the same static bundle as the web app, served from a private
 * app:// scheme (no file:// CORS problems, no local web server). It has no Node
 * access: context isolation and the sandbox are on, Node integration is off,
 * and a strict Content-Security-Policy is set on every response. Navigation is
 * locked to the app itself; only external http(s) links open in the browser.
 */

const DEV_URL = process.env.VITE_DEV_SERVER_URL || '';
const isDev = Boolean(DEV_URL);
const SMOKE = Boolean(process.env.FA_SMOKE);
const APP_SCHEME = 'app';
const APP_HOST = 'archive';
const APP_URL = `${APP_SCHEME}://${APP_HOST}/index.html`;
const DIST_DIR = path.join(__dirname, '..', 'dist');
const ICON_PATH = path.join(__dirname, '..', 'build', 'icon.png');
const PKG = require('../package.json');
const APP_VERSION = PKG.version;
const APP_STAGE = PKG.beta ? 'Beta' : '';
const WINDOW_TITLE = `Everline ${APP_VERSION}${APP_STAGE ? ` · ${APP_STAGE}` : ''}`;
app.setName('Everline');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "media-src 'self' data: blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true },
  },
]);

function isAppUrl(url) {
  if (isDev) return url.startsWith(DEV_URL);
  return url.startsWith(`${APP_SCHEME}://${APP_HOST}/`);
}

function openExternal(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      shell.openExternal(parsed.toString());
    }
  } catch {
    /* Ignore malformed links. */
  }
}

function serveBundle() {
  protocol.handle(APP_SCHEME, async (request) => {
    try {
      const url = new URL(request.url);
      if (url.host !== APP_HOST) return new Response('Not found', { status: 404 });
      let rel = decodeURIComponent(url.pathname);
      if (!rel || rel === '/') rel = '/index.html';
      const target = path.resolve(DIST_DIR, `.${rel}`);
      if (target !== DIST_DIR && !target.startsWith(DIST_DIR + path.sep)) {
        return new Response('Not found', { status: 404 });
      }
      const body = await fs.readFile(target);
      const type = MIME[path.extname(target).toLowerCase()] || 'application/octet-stream';
      return new Response(body, {
        status: 200,
        headers: {
          'Content-Type': type,
          'Content-Security-Policy': CSP,
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'no-referrer',
        },
      });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}

function hardenSession() {
  const ses = session.defaultSession;
  if (!isDev) {
    ses.webRequest.onHeadersReceived((details, callback) => {
      const headers = { ...details.responseHeaders };
      for (const key of Object.keys(headers)) {
        if (key.toLowerCase() === 'content-security-policy') delete headers[key];
      }
      headers['Content-Security-Policy'] = [CSP];
      callback({ responseHeaders: headers });
    });
  }
  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  ses.setPermissionCheckHandler(() => false);
}

function runSmokeTest(win) {
  const messages = [];
  win.webContents.on('console-message', (event) => {
    const level = event.level ?? event.params?.level;
    if (level === 'error' || level === 3) messages.push(String(event.message ?? ''));
  });
  win.webContents.once('did-finish-load', async () => {
    try {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      const result = await win.webContents.executeJavaScript(
        `JSON.stringify({
          title: document.title,
          rootChildren: document.getElementById('root')?.children.length || 0,
          welcome: Boolean(document.querySelector('.welcome-dialog')),
          logoLoaded: Boolean(document.querySelector('.welcome-dialog__logo')?.naturalWidth),
          theme: document.documentElement.dataset.theme,
          hash: location.hash
        })`,
      );
      const info = JSON.parse(result);
      console.log(`SMOKE_RESULT ${JSON.stringify({ ...info, errorMessages: messages })}`);
      app.exit(info.rootChildren > 0 && messages.length === 0 ? 0 : 2);
    } catch (err) {
      console.log(`SMOKE_RESULT ${JSON.stringify({ failed: String(err), errorMessages: messages })}`);
      app.exit(3);
    }
  });
}

function createWindow() {
  const isMac = process.platform === 'darwin';
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: WINDOW_TITLE,
    backgroundColor: '#05070f',
    icon: ICON_PATH,
    // On macOS the window controls sit inset over the app's own top bar, so
    // there is no grey system title bar. The top bar becomes the drag handle.
    ...(isMac ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 22, y: 29 } } : {}),
    autoHideMenuBar: !isMac,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      spellcheck: false,
      devTools: isDev,
    },
  });

  if (SMOKE) {
    runSmokeTest(win);
  } else {
    win.once('ready-to-show', () => win.show());
  }

  // Lock the window to the app. External links open in the system browser.
  win.webContents.on('will-navigate', (event, url) => {
    if (isAppUrl(url)) return;
    event.preventDefault();
    openExternal(url);
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-attach-webview', (event) => event.preventDefault());

  if (isDev) {
    win.loadURL(DEV_URL);
  } else {
    win.loadURL(APP_URL);
  }
  return win;
}

// The default macOS menu takes its first label from the Electron binary, which
// reads "Electron" in development. This menu names the app correctly in both
// development and packaged builds.
function buildMenu() {
  const template = [
    {
      label: 'Everline',
      submenu: [
        { label: 'About Everline', role: 'about' },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide', label: 'Hide Everline' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit', label: 'Quit Everline' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Window',
      submenu: [{ role: 'minimize' }, { role: 'zoom' }, { type: 'separator' }, { role: 'front' }],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    if (process.platform === 'darwin') {
      app.setAboutPanelOptions({
        applicationName: 'Everline',
        applicationVersion: APP_VERSION,
        version: APP_STAGE || APP_VERSION,
        credits: APP_STAGE
          ? `A living family constellation.\n${APP_STAGE} build ${APP_VERSION}.`
          : 'A living family constellation.',
      });
    }
    if (process.platform === 'darwin' && app.dock && !SMOKE) {
      try {
        app.dock.setIcon(ICON_PATH);
      } catch {
        /* The dock icon is optional. */
      }
    }
    if (!isDev) serveBundle();
    hardenSession();
    if (process.platform === 'darwin') buildMenu();
    else Menu.setApplicationMenu(null);
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-attach-webview', (event) => event.preventDefault());
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
