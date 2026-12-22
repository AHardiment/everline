#!/usr/bin/env bash
# Build a drag-to-Applications disk image from the packaged universal app.
# Run `node scripts/package.mjs --platform=darwin --arch=universal` first.
set -euo pipefail
cd "$(dirname "$0")/.."

APP="release/Everline-darwin-universal/Everline.app"
if [ ! -d "$APP" ]; then
  echo "Missing $APP. Run: node scripts/package.mjs --platform=darwin --arch=universal" >&2
  exit 1
fi

STAGE="release/dmg-root"
rm -rf "$STAGE" artifacts/Everline-macos.dmg
mkdir -p "$STAGE" artifacts
cp -R "$APP" "$STAGE/"
ln -s /Applications "$STAGE/Applications"

hdiutil create -volname "Everline" -srcfolder "$STAGE" -ov -format UDZO artifacts/Everline-macos.dmg
rm -rf "$STAGE"
ls -lh artifacts/Everline-macos.dmg
