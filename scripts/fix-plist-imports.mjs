/**
 * plist 5+ is ESM with named exports only, and plist 3 (which had a default
 * export) has a published security advisory. The @electron packaging tools
 * still write `import plist from 'plist'`, so this postinstall step changes
 * those imports to `import * as plist from 'plist'`. It runs after every
 * `npm install` and `npm ci` and is safe to run again.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const modulesDir = path.join(root, 'node_modules', '@electron');
const OLD = /import plist from ['"]plist['"];/g;
const NEW = "import * as plist from 'plist';";

async function collectJs(dir, out = []) {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await collectJs(full, out);
    else if (entry.isFile() && entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

const scopes = await fs.readdir(modulesDir, { withFileTypes: true }).catch(() => []);
let changed = 0;
for (const scope of scopes) {
  if (!scope.isDirectory()) continue;
  const distDir = path.join(modulesDir, scope.name, 'dist');
  for (const file of await collectJs(distDir)) {
    const source = await fs.readFile(file, 'utf8');
    if (!OLD.test(source)) continue;
    OLD.lastIndex = 0;
    await fs.writeFile(file, source.replace(OLD, NEW));
    changed += 1;
  }
}
if (changed) console.log(`fix-plist-imports: updated ${changed} file${changed === 1 ? '' : 's'}`);
