/**
 * Package Everline as a desktop app with @electron/packager.
 *
 * The app version comes from package.json. Run:
 *   npm run package                          (current platform and arch)
 *   node scripts/package.mjs --platform=win32 --arch=x64
 *
 * Output: release/Everline-<platform>-<arch>/
 */
import { packager } from '@electron/packager';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8'));

const arg = (name) => {
  const hit = process.argv.slice(2).find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split('=')[1] : '';
};

const platform = arg('platform') || process.platform;
const arch = arg('arch') || process.arch;
const outDir = path.join(root, 'release');

const iconFile = platform === 'darwin' ? 'build/icon.icns' : platform === 'win32' ? 'build/icon.ico' : 'build/icon.png';

const appPaths = await packager({
  dir: root,
  out: outDir,
  name: 'Everline',
  executableName: 'Everline',
  appVersion: pkg.version,
  buildVersion: pkg.version,
  platform,
  arch,
  icon: path.join(root, iconFile),
  overwrite: true,
  asar: false,
  prune: true,
  appBundleId: 'com.ahardiment.everline',
  appCategoryType: 'public.app-category.lifestyle',
  appCopyright: `Copyright © ${new Date().getFullYear()} Alex Hardiment`,
  darwinDarkModeSupport: true,
  win32metadata: {
    CompanyName: 'AHardiment',
    FileDescription: 'Everline — a living family constellation',
    ProductName: 'Everline',
    InternalName: 'Everline',
    OriginalFilename: 'Everline.exe',
  },
  // The renderer is fully bundled by Vite into dist/, and the main process
  // needs only electron/, build/icon.png and package.json. Everything else
  // (sources, node_modules, docs, screenshots, private files) is left out.
  ignore: [
    /^\/\.git($|\/)/,
    /^\/\.github($|\/)/,
    /^\/\.freebuff($|\/)/,
    /^\/\.cloud-attachments($|\/)/,
    /^\/node_modules($|\/)/,
    /^\/src($|\/)/,
    /^\/docs($|\/)/,
    /^\/examples($|\/)/,
    /^\/scripts($|\/)/,
    /^\/public($|\/)/,
    /^\/vendor($|\/)/,
    /^\/release($|\/)/,
    /^\/artifacts($|\/)/,
    /^\/The family atlas/,
    /^\/eslint\.config\.js$/,
    /^\/vite\.config\.js$/,
    /^\/tsconfig\.json$/,
    /^\/index\.html$/,
    /^\/README\.md$/,
    /^\/LICENSE$/,
    /^\/package-lock\.json$/,
    /^\/build\/icon\.(icns|ico|svg)$/,
  ],
});

console.log(`Packaged Everline ${pkg.version}${pkg.beta ? ' Beta' : ''} for ${platform}/${arch}:`);
for (const p of appPaths) console.log(`  ${path.relative(root, p)}`);
