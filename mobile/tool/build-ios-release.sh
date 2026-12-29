#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
config=ios/Flutter/Signing.xcconfig
if ! grep -Eq '^[[:space:]]*DEVELOPMENT_TEAM[[:space:]]*=[[:space:]]*[A-Z0-9]{10}[[:space:]]*$' "$config" 2>/dev/null; then
  echo 'Set DEVELOPMENT_TEAM in ios/Flutter/Signing.xcconfig before archiving.' >&2
  exit 1
fi
marker=$(mktemp)
trap 'unlink "$marker"' EXIT
flutter build ipa --release --export-method app-store "$@"
archive=build/ios/archive/Runner.xcarchive/Products/Applications/Runner.app
bash tool/check-store-build.sh "$archive"
codesign --verify --deep --strict "$archive"
find build/ios/ipa -name '*.ipa' -newer "$marker" -print -quit | grep -q . || { echo "IPA export failed. Check distribution signing." >&2; exit 1; }
