import pkg from '../../package.json';

/* Single source of truth for the version shown in the app. Bump it in package.json. */
export const APP_VERSION = pkg.version;
export const APP_STAGE = pkg.beta ? 'Beta' : '';
export const APP_VERSION_LABEL = APP_STAGE ? `v${APP_VERSION} · ${APP_STAGE}` : `v${APP_VERSION}`;
