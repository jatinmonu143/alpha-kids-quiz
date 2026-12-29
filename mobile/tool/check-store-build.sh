#!/bin/bash
# Inspect the actual build output, including resources left by incremental builds.
set -euo pipefail
target=${1:-}
fail() { echo "$1" >&2; exit 1; }
case "$target" in
  *.app)
    test -d "$target" || fail 'Missing iOS app bundle.'
    manifest="$target/PrivacyInfo.xcprivacy"
    plutil -lint "$target/Info.plist" "$manifest" >/dev/null
    test "$(plutil -extract NSPrivacyTracking raw -o - "$manifest")" = false ||
      fail 'Check the iOS privacy manifest and tracking setting.'
    info=$(plutil -p "$target/Info.plist")
    if grep -Eiq 'GID(Client|ServerClient)ID|googleusercontent\.apps' <<< "$info" ||
       test -n "$(find "$target" \( -iname '*GoogleSignIn*' -o -iname '*google_sign_in*' \) -print -quit)"; then
      fail 'Google sign-in configuration or resources found. Rebuild in a clean output directory.'
    fi
    ;;
  *.apk|*.aab)
    test -f "$target" || fail 'Missing Android package.'
    pattern='classes*.dex'
    if [[ "$target" == *.aab ]]; then pattern='base/dex/classes*.dex'; fi
    # Stream the complete archive member so pipefail also catches decompression failures.
    matches=$(unzip -p "$target" "$pattern" | { LC_ALL=C grep -acE 'io/flutter/plugins/googlesignin|com/google/android/gms/auth/api/signin|plugins.flutter.io/google_sign_in' || test "$?" = 1; })
    test "$matches" = 0 || fail 'Google sign-in classes found in Android package.'
    ;;
  *) fail 'Pass a built .app, .apk or .aab path.' ;;
esac
echo "Store build checks passed for $target"
